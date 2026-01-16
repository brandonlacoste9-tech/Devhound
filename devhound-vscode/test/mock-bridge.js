/**
 * DevHound Mock Neural Bridge
 * Simulates the backend server for testing the VS Code extension
 * Run: node test/mock-bridge.js
 */

const http = require('http');

const PORT = 4000;
const startTime = Date.now();
let ledgerEntries = 0;

// Issue Detection Engine
function detectIssues(code, language) {
    const issues = [];
    const lines = code.split('\n');

    lines.forEach((line, index) => {
        const lineNum = index + 1;

        // JavaScript/TypeScript checks
        if (['javascript', 'typescript'].includes(language)) {
            // Missing semicolons (simple heuristic)
            if (/[a-zA-Z0-9'")\]]\s*$/.test(line) &&
                !line.trim().endsWith('{') &&
                !line.trim().endsWith('}') &&
                !line.trim().endsWith(',') &&
                !line.trim().startsWith('//') &&
                !line.trim().startsWith('*') &&
                !line.trim().startsWith('import') &&
                !line.trim().startsWith('export') &&
                line.trim().length > 0) {

                const col = line.length;
                if (!line.trim().endsWith(';')) {
                    issues.push({
                        id: `semi-${lineNum}`,
                        line: lineNum,
                        column: col,
                        endColumn: col + 1,
                        severity: 'warning',
                        message: 'Missing semicolon',
                        code: 'semi',
                        source: 'devhound',
                        fixAvailable: true
                    });
                }
            }

            // console.log detection
            if (line.includes('console.log')) {
                const col = line.indexOf('console.log') + 1;
                issues.push({
                    id: `no-console-${lineNum}`,
                    line: lineNum,
                    column: col,
                    endColumn: col + 11,
                    severity: 'warning',
                    message: 'Unexpected console.log statement',
                    code: 'no-console',
                    source: 'devhound',
                    fixAvailable: true
                });
            }

            // var usage
            if (/\bvar\s+/.test(line)) {
                const col = line.indexOf('var') + 1;
                issues.push({
                    id: `no-var-${lineNum}`,
                    line: lineNum,
                    column: col,
                    endColumn: col + 3,
                    severity: 'warning',
                    message: 'Use let or const instead of var',
                    code: 'no-var',
                    source: 'devhound',
                    fixAvailable: true
                });
            }

            // == instead of ===
            if (/[^=!<>]={2}[^=]/.test(line)) {
                const col = line.search(/[^=!<>]={2}[^=]/) + 2;
                issues.push({
                    id: `eqeqeq-${lineNum}`,
                    line: lineNum,
                    column: col,
                    endColumn: col + 2,
                    severity: 'error',
                    message: 'Use === instead of ==',
                    code: 'eqeqeq',
                    source: 'devhound',
                    fixAvailable: true
                });
            }
        }

        // Python checks
        if (language === 'python') {
            // print() statements
            if (/\bprint\s*\(/.test(line) && !line.trim().startsWith('#')) {
                const col = line.indexOf('print') + 1;
                issues.push({
                    id: `no-print-${lineNum}`,
                    line: lineNum,
                    column: col,
                    endColumn: col + 5,
                    severity: 'warning',
                    message: 'Consider using logging instead of print',
                    code: 'no-print',
                    source: 'devhound',
                    fixAvailable: false
                });
            }
        }
    });

    return issues;
}

// Apply fixes to code
function applyFixes(code, language, issueIds) {
    let healedCode = code;
    const changes = [];
    const lines = code.split('\n');

    lines.forEach((line, index) => {
        const lineNum = index + 1;
        let newLine = line;

        if (['javascript', 'typescript'].includes(language)) {
            // Fix console.log (remove the line)
            if (line.includes('console.log') &&
                (!issueIds || issueIds.includes(`no-console-${lineNum}`))) {
                newLine = '// ' + line.trim() + ' // DevHound: commented out';
                changes.push({
                    line: lineNum,
                    original: line,
                    fixed: newLine,
                    issueId: `no-console-${lineNum}`
                });
            }

            // Fix var -> let
            if (/\bvar\s+/.test(newLine) &&
                (!issueIds || issueIds.includes(`no-var-${lineNum}`))) {
                const fixed = newLine.replace(/\bvar\s+/, 'let ');
                changes.push({
                    line: lineNum,
                    original: newLine,
                    fixed: fixed,
                    issueId: `no-var-${lineNum}`
                });
                newLine = fixed;
            }

            // Fix == -> ===
            if (/[^=!<>]={2}[^=]/.test(newLine) &&
                (!issueIds || issueIds.includes(`eqeqeq-${lineNum}`))) {
                const fixed = newLine.replace(/([^=!<>])={2}([^=])/g, '$1===$2');
                changes.push({
                    line: lineNum,
                    original: newLine,
                    fixed: fixed,
                    issueId: `eqeqeq-${lineNum}`
                });
                newLine = fixed;
            }
        }

        lines[index] = newLine;
    });

    healedCode = lines.join('\n');
    return { healedCode, changes };
}

// Request handler
function handleRequest(req, res) {
    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, X-DevHound-Signature');

    if (req.method === 'OPTIONS') {
        res.writeHead(204);
        res.end();
        return;
    }

    const url = req.url;

    // Status endpoint
    if (url === '/status' && req.method === 'GET') {
        res.writeHead(200);
        res.end(JSON.stringify({
            version: '0.1.0-mock',
            uptime: Date.now() - startTime,
            ledgerEntries: ledgerEntries
        }));
        return;
    }

    // Scan endpoint
    if (url === '/scan' && req.method === 'POST') {
        let body = '';
        req.on('data', chunk => body += chunk);
        req.on('end', () => {
            try {
                const { filePath, content, language } = JSON.parse(body);
                const startScan = Date.now();
                const issues = detectIssues(content, language);
                ledgerEntries++;

                console.log(`[SCAN] ${filePath} - ${issues.length} issues found`);

                res.writeHead(200);
                res.end(JSON.stringify({
                    success: true,
                    filePath,
                    language,
                    issues,
                    scanTime: Date.now() - startScan,
                    timestamp: new Date().toISOString()
                }));
            } catch (err) {
                res.writeHead(400);
                res.end(JSON.stringify({ success: false, error: err.message }));
            }
        });
        return;
    }

    // Heal endpoint
    if (url === '/heal' && req.method === 'POST') {
        let body = '';
        req.on('data', chunk => body += chunk);
        req.on('end', () => {
            try {
                const { filePath, content, language, issueIds } = JSON.parse(body);
                const startHeal = Date.now();

                const issuesBefore = detectIssues(content, language);
                const { healedCode, changes } = applyFixes(content, language, issueIds);
                const issuesAfter = detectIssues(healedCode, language);
                ledgerEntries++;

                console.log(`[HEAL] ${filePath} - Fixed ${changes.length} issues`);

                res.writeHead(200);
                res.end(JSON.stringify({
                    success: true,
                    filePath,
                    originalCode: content,
                    healedCode,
                    issuesFixed: changes.length,
                    issuesRemaining: issuesAfter.length,
                    changes,
                    healTime: Date.now() - startHeal
                }));
            } catch (err) {
                res.writeHead(400);
                res.end(JSON.stringify({ success: false, error: err.message }));
            }
        });
        return;
    }

    // 404
    res.writeHead(404);
    res.end(JSON.stringify({ error: 'Not found' }));
}

// Start server
const server = http.createServer(handleRequest);
server.listen(PORT, () => {
    console.log('');
    console.log('  DEVHOUND MOCK NEURAL BRIDGE');
    console.log('  ===========================');
    console.log(`  Bridge online at http://localhost:${PORT}`);
    console.log('');
    console.log('  Endpoints:');
    console.log('    GET  /status  - Server status');
    console.log('    POST /scan    - Scan code for issues');
    console.log('    POST /heal    - Auto-fix issues');
    console.log('');
    console.log('  Press Ctrl+C to stop');
    console.log('');
});
