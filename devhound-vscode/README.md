# DevHound VS Code Extension

Autonomous code healing powered by the Ralph Loop.

## Quick Start

### 1. Start the Mock Server
```bash
cd devhound-vscode
npm install
node test/mock-bridge.js
```

### 2. Compile & Run
```bash
npm run compile
```

Then press **F5** in VS Code to launch the Extension Development Host.

### 3. Test It
1. Open a `.js` or `.ts` file
2. Press `Ctrl+Shift+D` to scan
3. Press `Ctrl+Shift+H` to auto-heal

## Commands

| Command | Shortcut | Description |
|---------|----------|-------------|
| DevHound: Scan | `Ctrl+Shift+D` | Scan current file for issues |
| DevHound: Heal | `Ctrl+Shift+H` | Auto-fix issues |
| DevHound: Toggle Auto-Fix | - | Enable/disable fix on save |
| DevHound: Show Status | - | Show connection status |

## Settings

```json
{
  "devhound.serverUrl": "http://localhost:4000",
  "devhound.autoFixOnSave": false,
  "devhound.enabledLanguages": ["javascript", "typescript", "python"],
  "devhound.hmacSecret": ""
}
```

## What It Detects (Mock Server)

- Missing semicolons
- `console.log` statements
- `var` usage (suggests `let`/`const`)
- `==` instead of `===`
- Python `print()` statements

## Architecture

```
VS Code Extension (client.ts)
        │
        ▼
Neural Bridge Server (port 4000)
        │
        ▼
   Ralph Loop Engine
```
