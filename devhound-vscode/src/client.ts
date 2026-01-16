/**
 * DevHound Client - Connects VS Code to the Neural Bridge server
 */

import axios, { AxiosInstance, AxiosError } from 'axios';
import * as crypto from 'crypto';

// Types
export interface DiagnosticIssue {
    id: string;
    line: number;
    column: number;
    endLine?: number;
    endColumn?: number;
    severity: 'error' | 'warning' | 'info' | 'hint';
    message: string;
    code?: string;
    source: string;
    fixAvailable: boolean;
}

export interface ScanResult {
    success: boolean;
    filePath: string;
    language: string;
    issues: DiagnosticIssue[];
    scanTime: number;
    timestamp: string;
}

export interface HealResult {
    success: boolean;
    filePath: string;
    originalCode: string;
    healedCode: string;
    issuesFixed: number;
    issuesRemaining: number;
    changes: Array<{
        line: number;
        original: string;
        fixed: string;
        issueId: string;
    }>;
    healTime: number;
}

export interface BridgeStatus {
    online: boolean;
    version: string;
    uptime: number;
    ledgerEntries: number;
}

// Client Implementation
export class DevHoundClient {
    private client: AxiosInstance;
    private hmacSecret: string;

    constructor(baseURL: string = 'http://localhost:4000', hmacSecret: string = '') {
        this.hmacSecret = hmacSecret;
        this.client = axios.create({
            baseURL,
            timeout: 30000,
            headers: { 'Content-Type': 'application/json' }
        });
    }

    updateConfig(baseURL: string, hmacSecret: string): void {
        this.hmacSecret = hmacSecret;
        this.client = axios.create({
            baseURL,
            timeout: 30000,
            headers: { 'Content-Type': 'application/json' }
        });
    }

    private generateHmac(payload: string): string {
        if (!this.hmacSecret) return '';
        return crypto.createHmac('sha256', this.hmacSecret).update(payload).digest('hex');
    }

    async checkStatus(): Promise<BridgeStatus> {
        try {
            const response = await this.client.get('/status');
            return { online: true, ...response.data };
        } catch {
            return { online: false, version: 'unknown', uptime: 0, ledgerEntries: 0 };
        }
    }

    async scanFile(filePath: string, content: string, language: string): Promise<ScanResult> {
        const payload = JSON.stringify({ filePath, content, language });
        const headers: Record<string, string> = {};

        if (this.hmacSecret) {
            headers['X-DevHound-Signature'] = this.generateHmac(payload);
        }

        try {
            const response = await this.client.post('/scan', { filePath, content, language }, { headers });
            return response.data;
        } catch (error) {
            const axiosError = error as AxiosError;
            throw new Error(`Scan failed: ${axiosError.message}`);
        }
    }

    async healFile(filePath: string, content: string, language: string, issueIds?: string[]): Promise<HealResult> {
        const payload = JSON.stringify({ filePath, content, language, issueIds });
        const headers: Record<string, string> = {};

        if (this.hmacSecret) {
            headers['X-DevHound-Signature'] = this.generateHmac(payload);
        }

        try {
            const response = await this.client.post('/heal', { filePath, content, language, issueIds }, { headers });
            return response.data;
        } catch (error) {
            const axiosError = error as AxiosError;
            throw new Error(`Heal failed: ${axiosError.message}`);
        }
    }
}
