/** Host-only helpers that turn an uploaded file into plain resume text. */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
/** First usable Python interpreter, or the bare `python` fallback. */
function pythonExecutable() {
    const candidates = [
        process.env.DSH_PYTHON,
        path.join(process.env.DSH_HOME || path.join(os.homedir(), '.dsh'), 'dsh-runtimes', 'dsh-primary-runtime', 'dependencies', 'python', 'python.exe'),
        'python',
    ].filter((candidate) => Boolean(candidate));
    for (const candidate of candidates) {
        try {
            if (candidate === 'python' || fs.existsSync(candidate))
                return candidate;
        }
        catch { /* try next */ }
    }
    return 'python';
}
const PDF_SCRIPT = [
    'import sys',
    'from pypdf import PdfReader',
    'r = PdfReader(sys.argv[1])',
    "print('\\n'.join((p.extract_text() or '') for p in r.pages))",
].join('\n');
const DOCX_SCRIPT = [
    'import sys',
    'from docx import Document',
    'd = Document(sys.argv[1])',
    "out = [p.text for p in d.paragraphs if p.text.strip()]",
    'for table in d.tables:',
    '    for row in table.rows:',
    "        out.append('\\t'.join(c.text for c in row.cells))",
    "print('\\n'.join(out))",
].join('\n');
/** Run the PDF or DOCX extractor script against one temp file. */
function viaPython(filePath, ext) {
    const script = ext === '.pdf' ? PDF_SCRIPT : DOCX_SCRIPT;
    const result = spawnSync(pythonExecutable(), ['-c', script, filePath], {
        encoding: 'utf8', timeout: 30000, maxBuffer: 20 * 1024 * 1024,
        env: { ...process.env, PYTHONIOENCODING: 'utf-8', PYTHONUTF8: '1' },
    });
    if (result.error)
        throw new Error('无法运行简历解析器：' + result.error.message);
    if (result.status !== 0)
        throw new Error('简历解析失败：' + String(result.stderr || result.stdout || 'python error').slice(0, 300));
    return String(result.stdout || '').trim();
}
/**
 * @param fileName uploaded file name (its extension picks the extractor)
 * @param buffer raw file bytes
 * @returns plain text
 */
export function extractResumeText(fileName, buffer) {
    const ext = path.extname(String(fileName || '')).toLowerCase();
    if (['.txt', '.md', '.markdown', '.json', '.csv', '.text'].includes(ext) || !ext) {
        return buffer.toString('utf8').replace(/^\uFEFF/, '');
    }
    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'jobpilot-resume-'));
    const tempPath = path.join(tempDir, 'upload' + ext);
    try {
        fs.writeFileSync(tempPath, buffer);
        const text = viaPython(tempPath, ext);
        if (!text.trim())
            throw new Error('未从简历中提取到文字。扫描版 PDF 请先转成可复制文字的 PDF/DOCX，或直接粘贴简历文字。');
        return text;
    }
    finally {
        try {
            fs.rmSync(tempDir, { recursive: true, force: true });
        }
        catch { /* best effort */ }
    }
}
