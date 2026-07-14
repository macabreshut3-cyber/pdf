import { PDFDocument, PDFName, PDFRef, PDFDict, PDFString, PDFHexString, PDFArray } from 'pdf-lib';
import { OutlineItem, MergeItem, ImageItem } from '../types';

export async function checkNeedsPassword(file: File): Promise<boolean> {
  try {
    const arrayBuffer = await file.arrayBuffer();
    await PDFDocument.load(arrayBuffer, { ignoreEncryption: false });
    return false;
  } catch (error: any) {
    if (error.message?.toLowerCase().includes('password') || error.message?.toLowerCase().includes('encrypted')) {
      return true;
    }
    throw error;
  }
}

export async function unlockPdf(file: File, password?: string): Promise<Uint8Array> {
  const arrayBuffer = await file.arrayBuffer();
  // @ts-ignore: pdf-lib may support password internally or in certain environments
  const pdfDoc = await PDFDocument.load(arrayBuffer, { password, ignoreEncryption: false } as any);
  return await pdfDoc.save();
}

// PDF 파일의 페이지 수를 가져오는 함수
export async function getPdfPageCount(file: File): Promise<number> {
  const arrayBuffer = await file.arrayBuffer();
  const pdfDoc = await PDFDocument.load(arrayBuffer, { ignoreEncryption: true });
  return pdfDoc.getPageCount();
}

// PDF 문자열 디코딩 (Korean / UTF-16BE 지원)
function decodePdfString(pdfStr: PDFString | PDFHexString): string {
  const bytes = pdfStr.asBytes();
  
  // UTF-16BE (BOM: FE FF)
  if (bytes[0] === 0xFE && bytes[1] === 0xFF) {
    let str = '';
    for (let i = 2; i < bytes.length; i += 2) {
      if (i + 1 < bytes.length) {
        const code = (bytes[i] << 8) | bytes[i + 1];
        str += String.fromCharCode(code);
      }
    }
    return str;
  }
  
  // UTF-8 (BOM: EF BB BF)
  if (bytes[0] === 0xEF && bytes[1] === 0xBB && bytes[2] === 0xBF) {
    return new TextDecoder('utf-8').decode(bytes.slice(3));
  }
  
  // Standard ASCII/Latin1 or fallback to TextDecoder
  try {
    // If standard decode works, return it
    return new TextDecoder('utf-8').decode(bytes);
  } catch (e) {
    return pdfStr.asString();
  }
}

// 개별 북마크 노드 파싱 함수
function parseOutlineItem(
  ref: PDFRef,
  context: any, // PDFContext
  pageRefs: PDFRef[],
): OutlineItem | null {
  try {
    const dict = context.lookup(ref);
    if (!(dict instanceof PDFDict)) return null;

    // 제목 파싱
    const titleObj = dict.get(PDFName.of('Title'));
    let title = '';
    if (titleObj instanceof PDFString || titleObj instanceof PDFHexString) {
      title = decodePdfString(titleObj);
    } else {
      title = '제목 없음';
    }

    // 페이지 인덱스 찾기
    let pageIndex = -1;
    const dest = dict.get(PDFName.of('Dest'));
    const action = dict.get(PDFName.of('A'));

    if (dest) {
      pageIndex = findPageIndexFromDest(dest, context, pageRefs);
    } else if (action instanceof PDFDict) {
      const s = action.get(PDFName.of('S'));
      if (s instanceof PDFName && s.asString() === '/GoTo') {
        const actionDest = action.get(PDFName.of('D'));
        if (actionDest) {
          pageIndex = findPageIndexFromDest(actionDest, context, pageRefs);
        }
      }
    }

    // 자식 북마크 재귀 파싱
    const children: OutlineItem[] = [];
    const firstRef = dict.get(PDFName.of('First'));
    if (firstRef instanceof PDFRef) {
      let currentRef: PDFRef | undefined = firstRef;
      while (currentRef) {
        const child = parseOutlineItem(currentRef, context, pageRefs);
        if (child) {
          children.push(child);
        }
        const childDict = context.lookup(currentRef);
        if (childDict instanceof PDFDict) {
          const nextRef = childDict.get(PDFName.of('Next'));
          currentRef = nextRef instanceof PDFRef ? nextRef : undefined;
        } else {
          currentRef = undefined;
        }
      }
    }

    return { title, pageIndex, children };
  } catch (error) {
    console.error('Error parsing outline item:', error);
    return null;
  }
}

// 대상(Destination)에서 페이지 인덱스를 매핑하는 헬퍼 함수
function findPageIndexFromDest(
  dest: any,
  context: any, // PDFContext
  pageRefs: PDFRef[],
): number {
  let resolvedDest = dest;
  if (dest instanceof PDFRef) {
    resolvedDest = context.lookup(dest);
  }

  if (resolvedDest instanceof PDFArray) {
    const pageRef = resolvedDest.get(0);
    if (pageRef instanceof PDFRef) {
      return pageRefs.findIndex(ref => ref.tag === pageRef.tag);
    }
  } else if (resolvedDest instanceof PDFName) {
    // Named destination, we lookup in catalog Dests if possible,
    // but in many simple PDFs, page index might not be readily available this way.
  }
  return -1;
}

// PDF 파일에서 모든 북마크(Outlines) 추출
export async function getPdfBookmarks(file: File): Promise<OutlineItem[]> {
  try {
    const arrayBuffer = await file.arrayBuffer();
    const pdfDoc = await PDFDocument.load(arrayBuffer, { ignoreEncryption: true });
    
    const pageRefs = pdfDoc.getPages().map(page => page.ref);
    const context = pdfDoc.context;
    const catalog = pdfDoc.catalog;
    
    const outlinesRef = catalog.get(PDFName.of('Outlines'));
    if (!(outlinesRef instanceof PDFRef)) return [];

    const outlines = context.lookup(outlinesRef);
    if (!(outlines instanceof PDFDict)) return [];

    const firstRef = outlines.get(PDFName.of('First'));
    if (!(firstRef instanceof PDFRef)) return [];

    const bookmarks: OutlineItem[] = [];
    let currentRef: PDFRef | undefined = firstRef;
    
    while (currentRef) {
      const item = parseOutlineItem(currentRef, context, pageRefs);
      if (item) {
        bookmarks.push(item);
      }
      const itemDict = context.lookup(currentRef);
      if (itemDict instanceof PDFDict) {
        const nextRef = itemDict.get(PDFName.of('Next'));
        currentRef = nextRef instanceof PDFRef ? nextRef : undefined;
      } else {
        currentRef = undefined;
      }
    }
    
    return bookmarks;
  } catch (error) {
    console.error('Failed to parse PDF bookmarks:', error);
    return [];
  }
}

// 북마크 목록 평탄화 (Flat list of valid page starts)
export function flattenBookmarks(bookmarks: OutlineItem[]): { title: string; pageIndex: number }[] {
  const list: { title: string; pageIndex: number }[] = [];
  
  function recurse(items: OutlineItem[]) {
    for (const item of items) {
      if (item.pageIndex >= 0) {
        list.push({ title: item.title, pageIndex: item.pageIndex });
      }
      if (item.children && item.children.length > 0) {
        recurse(item.children);
      }
    }
  }
  
  recurse(bookmarks);
  
  // 중복 제거 및 페이지 순으로 정렬
  const uniqueList = list.filter((item, index, self) =>
    self.findIndex(t => t.pageIndex === item.pageIndex) === index
  );
  
  return uniqueList.sort((a, b) => a.pageIndex - b.pageIndex);
}

// 여러 이미지를 하나의 PDF로 병합
export async function mergeImagesToPdf(
  images: ImageItem[],
  pageSizeOption: 'fit' | 'a4_portrait' | 'a4_landscape',
  margin: number,
): Promise<Uint8Array> {
  const pdfDoc = await PDFDocument.create();

  // A4 크기 상수 (points)
  const A4_WIDTH = 595.27;
  const A4_HEIGHT = 841.89;

  for (const imgItem of images) {
    const arrayBuffer = await imgItem.file.arrayBuffer();
    const bytes = new Uint8Array(arrayBuffer);
    
    let embeddedImage;
    if (imgItem.file.type === 'image/png' || imgItem.file.name.toLowerCase().endsWith('.png')) {
      embeddedImage = await pdfDoc.embedPng(bytes);
    } else {
      embeddedImage = await pdfDoc.embedJpg(bytes);
    }

    const imgW = embeddedImage.width;
    const imgH = embeddedImage.height;

    if (pageSizeOption === 'fit') {
      // 이미지 크기에 맞춤
      const page = pdfDoc.addPage([imgW, imgH]);
      page.drawImage(embeddedImage, {
        x: 0,
        y: 0,
        width: imgW,
        height: imgH,
      });
    } else {
      // A4 세로 또는 가로
      const isPortrait = pageSizeOption === 'a4_portrait';
      const pageW = isPortrait ? A4_WIDTH : A4_HEIGHT;
      const pageH = isPortrait ? A4_HEIGHT : A4_WIDTH;
      
      const page = pdfDoc.addPage([pageW, pageH]);
      
      // 마진 제외 가용 영역
      const availW = pageW - 2 * margin;
      const availH = pageH - 2 * margin;
      
      const imgRatio = imgW / imgH;
      const availRatio = availW / availH;
      
      let drawW = availW;
      let drawH = availH;
      
      if (imgRatio > availRatio) {
        // 너비 기준 맞춤
        drawW = availW;
        drawH = availW / imgRatio;
      } else {
        // 높이 기준 맞춤
        drawH = availH;
        drawW = availH * imgRatio;
      }
      
      const x = margin + (availW - drawW) / 2;
      const y = margin + (availH - drawH) / 2;
      
      page.drawImage(embeddedImage, {
        x,
        y,
        width: drawW,
        height: drawH,
      });
    }
  }

  return await pdfDoc.save();
}

// 여러 PDF 파일을 하나로 병합
export async function mergePdfs(pdfs: MergeItem[]): Promise<Uint8Array> {
  const mergedPdf = await PDFDocument.create();

  for (const item of pdfs) {
    const arrayBuffer = await item.file.arrayBuffer();
    const srcPdf = await PDFDocument.load(arrayBuffer, { ignoreEncryption: true });
    
    const pageIndices = srcPdf.getPageIndices();
    const copiedPages = await mergedPdf.copyPages(srcPdf, pageIndices);
    
    copiedPages.forEach(page => {
      mergedPdf.addPage(page);
    });
  }

  return await mergedPdf.save();
}

// 하나의 PDF 파일을 여러 범위에 맞춰 분할
export async function splitPdf(
  file: File,
  splits: { name: string; pageIndices: number[] }[],
): Promise<{ name: string; bytes: Uint8Array }[]> {
  const arrayBuffer = await file.arrayBuffer();
  const srcPdf = await PDFDocument.load(arrayBuffer, { ignoreEncryption: true });
  const results: { name: string; bytes: Uint8Array }[] = [];

  for (const split of splits) {
    if (split.pageIndices.length === 0) continue;
    
    const newPdf = await PDFDocument.create();
    const copiedPages = await newPdf.copyPages(srcPdf, split.pageIndices);
    
    copiedPages.forEach(page => {
      newPdf.addPage(page);
    });
    
    const bytes = await newPdf.save();
    results.push({
      name: split.name.endsWith('.pdf') ? split.name : `${split.name}.pdf`,
      bytes,
    });
  }

  return results;
}

// 사용자 정의 페이지 범위 문자열 분석 ("1-3, 5, 8-10") -> 0-based page indices
export function parsePageRange(rangeStr: string, totalPages: number): number[] {
  const indices: number[] = [];
  const parts = rangeStr.split(',');

  for (const part of parts) {
    const trimmed = part.trim();
    if (!trimmed) continue;

    if (trimmed.includes('-')) {
      const [startStr, endStr] = trimmed.split('-');
      const start = parseInt(startStr.trim(), 10);
      const end = parseInt(endStr.trim(), 10);

      if (!isNaN(start) && !isNaN(end)) {
        // 1-based to 0-based
        const normStart = Math.max(1, Math.min(start, totalPages));
        const normEnd = Math.max(1, Math.min(end, totalPages));
        
        const actualStart = Math.min(normStart, normEnd) - 1;
        const actualEnd = Math.max(normStart, normEnd) - 1;

        for (let i = actualStart; i <= actualEnd; i++) {
          if (!indices.includes(i)) {
            indices.push(i);
          }
        }
      }
    } else {
      const pageNum = parseInt(trimmed, 10);
      if (!isNaN(pageNum)) {
        const index = pageNum - 1;
        if (index >= 0 && index < totalPages && !indices.includes(index)) {
          indices.push(index);
        }
      }
    }
  }

  return indices.sort((a, b) => a - b);
}
