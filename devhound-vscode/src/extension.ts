/**
 * DevHound VS Code Extension
 * Autonomous code healing powered by the Ralph Loop
 */

import * as vscode from 'vscode';
import { DevHoundClient, DiagnosticIssue, ScanResult, HealResult } from './client';

let statusBarItem: vscode.StatusBarItem;
let diagnosticCollection: vscode.DiagnosticCollection;
let client: DevHoundClient;
let autoFixEnabled: boolean = false;
let outputChannel: vscode.OutputChannel;

export function activate(context: vscode.ExtensionContext) {
    outputChannel = vscode.window.createOutputChannel('DevHound');
    outputChannel.appendLine('DevHound extension activated');

    // Initialize client
    const config = vscode.workspace.getConfiguration('devhound');
    client = new DevHoundClient(
        config.get('serverUrl', 'http://localhost:4000'),
        config.get('hmacSecret', '')
    );
    autoFixEnabled = config.get('autoFixOnSave', false);

    // Create diagnostics collection
    diagnosticCollection = vscode.languages.createDiagnosticCollection('devhound');
    context.subscriptions.push(diagnosticCollection);

    // Create status bar
    statusBarItem = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Right, 100);
    statusBarItem.command = 'devhound.showStatus';
    context.subscriptions.push(statusBarItem);
    updateStatusBar('$(search) DevHound', 'Click for status');

    // Register commands
    context.subscriptions.push(
        vscode.commands.registerCommand('devhound.scan', scanCurrentFile),
        vscode.commands.registerCommand('devhound.heal', healCurrentFile),
        vscode.commands.registerCommand('devhound.toggleAutoFix', toggleAutoFix),
        vscode.commands.registerCommand('devhound.showStatus', showStatus)
    );

    // Auto-fix on save
    context.subscriptions.push(
        vscode.workspace.onDidSaveTextDocument(async (document) => {
            if (autoFixEnabled && isEnabledLanguage(document.languageId)) {
                await healDocument(document);
            }
        })
    );

    // Config change listener
    context.subscriptions.push(
        vscode.workspace.onDidChangeConfiguration((e) => {
            if (e.affectsConfiguration('devhound')) {
                const config = vscode.workspace.getConfiguration('devhound');
                client.updateConfig(
                    config.get('serverUrl', 'http://localhost:4000'),
                    config.get('hmacSecret', '')
                );
                autoFixEnabled = config.get('autoFixOnSave', false);
            }
        })
    );

    // Initial status check
    checkBridgeStatus();
}

function updateStatusBar(text: string, tooltip: string): void {
    statusBarItem.text = text;
    statusBarItem.tooltip = tooltip;
    statusBarItem.show();
}

function isEnabledLanguage(languageId: string): boolean {
    const config = vscode.workspace.getConfiguration('devhound');
    const enabled = config.get<string[]>('enabledLanguages', ['javascript', 'typescript', 'python']);
    return enabled.includes(languageId);
}

async function checkBridgeStatus(): Promise<void> {
    const status = await client.checkStatus();
    if (status.online) {
        updateStatusBar('$(check) DevHound', `Online | v${status.version} | ${status.ledgerEntries} entries`);
    } else {
        updateStatusBar('$(warning) DevHound', 'Offline - Start the Neural Bridge server');
    }
}

async function scanCurrentFile(): Promise<void> {
    const editor = vscode.window.activeTextEditor;
    if (!editor) {
        vscode.window.showWarningMessage('No active file to scan');
        return;
    }

    const document = editor.document;
    if (!isEnabledLanguage(document.languageId)) {
        vscode.window.showInformationMessage(`DevHound: ${document.languageId} is not enabled`);
        return;
    }

    updateStatusBar('$(sync~spin) Scanning...', 'DevHound is scanning');

    try {
        const result = await client.scanFile(
            document.fileName,
            document.getText(),
            document.languageId
        );
        displayScanResults(document, result);
        outputChannel.appendLine(`Scan complete: ${result.issues.length} issues found`);
    } catch (error) {
        vscode.window.showErrorMessage(`DevHound scan failed: ${error}`);
        outputChannel.appendLine(`Scan error: ${error}`);
    }

    await checkBridgeStatus();
}

function displayScanResults(document: vscode.TextDocument, result: ScanResult): void {
    const diagnostics: vscode.Diagnostic[] = result.issues.map((issue) => {
        const range = new vscode.Range(
            issue.line - 1, issue.column - 1,
            (issue.endLine || issue.line) - 1, (issue.endColumn || issue.column + 10) - 1
        );

        const severity = {
            'error': vscode.DiagnosticSeverity.Error,
            'warning': vscode.DiagnosticSeverity.Warning,
            'info': vscode.DiagnosticSeverity.Information,
            'hint': vscode.DiagnosticSeverity.Hint
        }[issue.severity];

        const diagnostic = new vscode.Diagnostic(range, issue.message, severity);
        diagnostic.source = 'DevHound';
        diagnostic.code = issue.code;
        return diagnostic;
    });

    diagnosticCollection.set(document.uri, diagnostics);

    const msg = result.issues.length === 0
        ? 'No issues found'
        : `Found ${result.issues.length} issue(s)`;
    vscode.window.showInformationMessage(`DevHound: ${msg}`);
}

async function healCurrentFile(): Promise<void> {
    const editor = vscode.window.activeTextEditor;
    if (!editor) {
        vscode.window.showWarningMessage('No active file to heal');
        return;
    }
    await healDocument(editor.document);
}

async function healDocument(document: vscode.TextDocument): Promise<void> {
    if (!isEnabledLanguage(document.languageId)) return;

    updateStatusBar('$(heart) Healing...', 'DevHound is fixing issues');

    try {
        const result = await client.healFile(
            document.fileName,
            document.getText(),
            document.languageId
        );

        if (result.issuesFixed > 0) {
            await applyHeal(document, result);
            vscode.window.showInformationMessage(
                `DevHound: Fixed ${result.issuesFixed} issue(s)`
            );
        } else {
            vscode.window.showInformationMessage('DevHound: No issues to fix');
        }

        outputChannel.appendLine(`Heal complete: ${result.issuesFixed} fixed, ${result.issuesRemaining} remaining`);
    } catch (error) {
        vscode.window.showErrorMessage(`DevHound heal failed: ${error}`);
        outputChannel.appendLine(`Heal error: ${error}`);
    }

    await checkBridgeStatus();
}

async function applyHeal(document: vscode.TextDocument, result: HealResult): Promise<void> {
    const edit = new vscode.WorkspaceEdit();
    const fullRange = new vscode.Range(
        document.positionAt(0),
        document.positionAt(document.getText().length)
    );
    edit.replace(document.uri, fullRange, result.healedCode);
    await vscode.workspace.applyEdit(edit);
}

function toggleAutoFix(): void {
    autoFixEnabled = !autoFixEnabled;
    const config = vscode.workspace.getConfiguration('devhound');
    config.update('autoFixOnSave', autoFixEnabled, vscode.ConfigurationTarget.Workspace);

    vscode.window.showInformationMessage(
        `DevHound: Auto-fix on save ${autoFixEnabled ? 'enabled' : 'disabled'}`
    );
}

async function showStatus(): Promise<void> {
    const status = await client.checkStatus();

    const message = status.online
        ? `DevHound Online\nVersion: ${status.version}\nUptime: ${Math.floor(status.uptime / 1000)}s\nLedger Entries: ${status.ledgerEntries}`
        : 'DevHound Offline\n\nStart the Neural Bridge:\nnode test/mock-bridge.js';

    vscode.window.showInformationMessage(message, { modal: true });
}

export function deactivate() {
    if (diagnosticCollection) diagnosticCollection.dispose();
    if (statusBarItem) statusBarItem.dispose();
    if (outputChannel) outputChannel.dispose();
}
