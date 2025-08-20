import * as vscode from "vscode";
import * as fs from "fs";
import * as path from "path";
import { glob } from "glob";

const FILES_GLOB = "**/*.{ts,tsx}";

const importVersionRegex = /from\s+["']([^"']+)["']/g;

const importFixes: Record<string, string> = {
    "motion/react": "framer-motion",
};

function ensureJSXImportAndFix(filePath: string): void {
    let content = fs.readFileSync(filePath, "utf8");

    const hasUseClient = /["']use client["'];?/.test(content);
    content = content.replace(/["']use client["'];?\s*/g, "");

    content = content.replace(importVersionRegex, (match, pkgName: string) => {
        const cleaned = pkgName.replace(/(@[\d]+\.[\d]+\.[\d]+.*$)/, "");
        if (cleaned !== pkgName) {
            console.log(`Fixed versioned import in ${filePath}: ${pkgName} → ${cleaned}`);
        }
        return `from "${cleaned}"`;
    });

    for (const wrong in importFixes) {
        const correct = importFixes[wrong];
        const regex = new RegExp(`from\\s*['"]${wrong}['"]`, "g");
        content = content.replace(regex, `from "${correct}"`);
    }

    const importRegex = /import[\s\S]*?from\s*['"][^'"]+['"];?/g;
    const imports = content.match(importRegex) || [];
    const newImports: string[] = [];
    let hasJSXImport = false;

    for (let imp of imports) {
        if (/import\s+(type\s+)?\{\s*\}\s+from/.test(imp)) {continue;}

        if (imp.includes("JSX")) {
            hasJSXImport = true;
            imp = imp.replace(
                /import\s*\{[^}]*JSX[^}]*\}\s*from\s*['"]react['"]/,
                'import type { JSX } from "react";'
            );
        }

        newImports.push(imp);
    }

    if (content.includes("JSX") && !hasJSXImport) {
        newImports.unshift('import type { JSX } from "react";');
    }

    content = content.replace(importRegex, "").trimStart();
    const prefix = hasUseClient ? `"use client";\n\n` : "";
    content = prefix + [...newImports, content].join("\n") + "\n";

    fs.writeFileSync(filePath, content, "utf8");
    vscode.window.showInformationMessage(`✅ Fixed imports in: ${filePath}`);
}

async function runFix(): Promise<void> {
    const workspaceFolders = vscode.workspace.workspaceFolders;
    if (!workspaceFolders) {
        vscode.window.showErrorMessage("No workspace folder open.");
        return;
    }

    const rootPath = workspaceFolders[0].uri.fsPath;

    try {
        const files = await glob(FILES_GLOB, {
            cwd: rootPath,
            ignore: ["node_modules/**", "dist/**", "build/**"],
            absolute: true, // returns full paths
        });

        files.forEach(file => ensureJSXImportAndFix(file));
        vscode.window.showInformationMessage("✅ All files processed!");
    } catch (err) {
        vscode.window.showErrorMessage("❌ Error fixing imports");
        console.error(err);
    }
}


// This method is called when your extension is activated
export function activate(context: vscode.ExtensionContext): void {
    const disposable = vscode.commands.registerCommand("fix-imports.fixAll", runFix);
    context.subscriptions.push(disposable);
}

// This method is called when your extension is deactivated
export function deactivate(): void {}
