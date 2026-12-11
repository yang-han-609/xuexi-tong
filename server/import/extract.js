import path from 'node:path';
import { createRequire } from 'node:module';
import mammoth from 'mammoth';
import { PDFParse } from 'pdf-parse';

const require = createRequire(import.meta.url);
const pdfjsRoot = path.dirname(require.resolve('pdfjs-dist/package.json'));
const assetUrl = (name) => `${path.join(pdfjsRoot, name).split(path.sep).join('/')}/`;
const PDF_FONT_OPTIONS = {
  // 部分 PDF（如 ReportLab + STSong-Light）使用非嵌入 CID 字体且没有 ToUnicode，
  // 必须提供标准 CMap 才能把中文字形还原成 Unicode。
  cMapUrl: assetUrl('cmaps'),
  cMapPacked: true,
  standardFontDataUrl: assetUrl('standard_fonts'),
};

export const SUPPORTED_EXTENSIONS = new Set(['.docx', '.pdf', '.txt', '.md', '.json']);

export function isSupportedFile(filename) {
  return SUPPORTED_EXTENSIONS.has(path.extname(String(filename || '')).toLowerCase());
}

export async function extractText(buffer, filename) {
  const ext = path.extname(String(filename || '')).toLowerCase();

  if (ext === '.docx') {
    const result = await mammoth.extractRawText({ buffer });
    return result.value || '';
  }

  if (ext === '.pdf') {
    let text = '';
    try {
      const parser = new PDFParse({ data: new Uint8Array(buffer), ...PDF_FONT_OPTIONS });
      try {
        const result = await parser.getText();
        text = result.text || '';
      } finally {
        if (typeof parser.destroy === 'function') await parser.destroy();
      }
    } catch (error) {
      const reason = String(error.message || '文件可能已损坏或加密').replace(/[.。]+$/, '');
      throw new Error(`PDF 解析失败：${reason}。请换用文字版 PDF 后再导入。`);
    }
    const printable = text.replace(/--\s*\d+\s+of\s+\d+\s*--/gi, '').replace(/\s+/g, '');
    const meaningful = (printable.match(/[\u4e00-\u9fa5A-Za-z0-9]/g) || []).length;
    if (meaningful < 20) {
      throw new Error('没有从 PDF 中提取到文字，可能是扫描件或图片版 PDF，请先转换为文字版再导入。');
    }
    const garbled = (text.match(/[\ue000-\uf8ff\ufffd]/g) || []).length;
    if (garbled / printable.length > 0.3) {
      throw new Error('PDF 文字层异常（可能是特殊字体或扫描件），无法稳定识别，请转换为文字版后重试。');
    }
    return text;
  }

  if (ext === '.txt' || ext === '.md' || ext === '.json') {
    return buffer.toString('utf8');
  }

  throw new Error('仅支持 .docx、文字版 .pdf、.txt、.md、.json；不支持 .doc 和扫描版 PDF');
}
