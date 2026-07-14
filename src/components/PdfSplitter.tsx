import React, { useState, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Upload, FileText, X, Download, AlertCircle, Plus, Layers, Bookmark, Check, CheckSquare, Square, Info } from 'lucide-react';
import { SplitRange, OutlineItem } from '../types';
import { getPdfPageCount, getPdfBookmarks, flattenBookmarks, splitPdf, parsePageRange } from '../utils/pdfUtils';
import { ensureFolderExists, saveFileToDrive } from '../utils/googleDrive';
import { getAccessToken } from '../utils/firebaseAuth';
import JSZip from 'jszip';

export default function PdfSplitter() {
  const [file, setFile] = useState<File | null>(null);
  const [pageCount, setPageCount] = useState<number>(0);
  const [bookmarks, setBookmarks] = useState<OutlineItem[]>([]);
  const [flatBookmarks, setFlatBookmarks] = useState<{ title: string; pageIndex: number; calculatedRangeStr?: string; calculatedPageIndices?: number[] }[]>([]);
  const [splitMode, setSplitMode] = useState<'range' | 'bookmark'>('range');
  
  // 페이지 범위 분할 규칙 상태
  const [rangeRules, setRangeRules] = useState<SplitRange[]>([
    { id: '1', name: '분할파일_1', rangeStr: '1-2' },
  ]);

  // 선택된 북마크 상태 (북마크 타이틀을 key로 관리)
  const [checkedBookmarks, setCheckedBookmarks] = useState<Record<string, boolean>>({});

  const [isLoading, setIsLoading] = useState(false);
  const [isSplitting, setIsSplitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // PDF 파일 분석
  const handleFile = async (selectedFile: File) => {
    setError(null);
    setIsLoading(true);
    setFile(null);
    setBookmarks([]);
    setFlatBookmarks([]);
    setCheckedBookmarks({});

    try {
      // 페이지 수 조회
      const count = await getPdfPageCount(selectedFile);
      setPageCount(count);

      // Auto-save to Google Drive
      getAccessToken().then(async (token) => {
        if (token) {
          const folderId = await ensureFolderExists('myPDFHWP');
          await saveFileToDrive(selectedFile, selectedFile.name, 'application/pdf', folderId);
          console.log('Automatically saved to Drive:', selectedFile.name);
        }
      }).catch(err => console.error('Auto-save error', err));

      // 북마크 파싱
      const parsedBookmarks = await getPdfBookmarks(selectedFile);
      setBookmarks(parsedBookmarks);

      // 평탄화된 북마크 목록
      const flat = flattenBookmarks(parsedBookmarks);
      
      // 북마크별 범위 자동 계산
      const enrichedFlat = flat.map((bk, idx) => {
        const startPage = bk.pageIndex; // 0-based
        // 다음 북마크의 시작페이지 직전까지가 현재 북마크의 끝페이지
        const nextBk = flat[idx + 1];
        const endPage = nextBk ? nextBk.pageIndex - 1 : count - 1;
        
        const pageIndices: number[] = [];
        for (let i = startPage; i <= endPage; i++) {
          pageIndices.push(i);
        }

        // 1-based 범위 문자열
        const startNum = startPage + 1;
        const endNum = endPage + 1;
        const rangeStr = startNum === endNum ? `${startNum}` : `${startNum}-${endNum}`;

        return {
          ...bk,
          calculatedRangeStr: rangeStr,
          calculatedPageIndices: pageIndices,
        };
      });

      setFlatBookmarks(enrichedFlat);

      // 디폴트 범위 분할 규칙 초기화 (전체 페이지)
      setRangeRules([
        { id: '1', name: '분할파일_1', rangeStr: `1-${Math.min(count, 3)}` },
      ]);

      // 북마크가 존재하면 자동으로 북마크 탭 활성화
      if (enrichedFlat.length > 0) {
        setSplitMode('bookmark');
        // 전체 기본 선택
        const defaultChecked: Record<string, boolean> = {};
        enrichedFlat.forEach(b => {
          defaultChecked[b.title] = true;
        });
        setCheckedBookmarks(defaultChecked);
      } else {
        setSplitMode('range');
      }

      setFile(selectedFile);
    } catch (err: any) {
      console.error(err);
      setError('PDF 파일을 분석하는 중 오류가 발생했습니다. 암호화되었거나 손상된 파일일 수 있습니다.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      handleFile(e.dataTransfer.files[0]);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      handleFile(e.target.files[0]);
    }
  };

  // 범위 분할 규칙 추가
  const addRangeRule = () => {
    const nextId = (Math.max(...rangeRules.map(r => parseInt(r.id, 10) || 0), 0) + 1).toString();
    setRangeRules([
      ...rangeRules,
      { id: nextId, name: `분할파일_${nextId}`, rangeStr: '' },
    ]);
  };

  // 범위 분할 규칙 변경
  const updateRangeRule = (id: string, key: 'name' | 'rangeStr', value: string) => {
    setRangeRules(
      rangeRules.map((rule) => (rule.id === id ? { ...rule, [key]: value } : rule))
    );
  };

  // 범위 분할 규칙 삭제
  const removeRangeRule = (id: string) => {
    if (rangeRules.length === 1) return;
    setRangeRules(rangeRules.filter((rule) => rule.id !== id));
  };

  const formatSize = (bytes: number) => {
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i];
  };

  // 북마크 체크박스 토글
  const toggleBookmark = (title: string) => {
    setCheckedBookmarks(prev => ({
      ...prev,
      [title]: !prev[title]
    }));
  };

  const toggleAllBookmarks = (check: boolean) => {
    const next: Record<string, boolean> = {};
    flatBookmarks.forEach(b => {
      next[b.title] = check;
    });
    setCheckedBookmarks(next);
  };

  // 개별 파일 직접 분할 다운로드
  const handleSplitSingle = async (name: string, rangeStr: string) => {
    if (!file) return;
    const pageIndices = parsePageRange(rangeStr, pageCount);
    if (pageIndices.length === 0) {
      alert('올바른 페이지 범위를 입력해 주세요.');
      return;
    }

    try {
      const result = await splitPdf(file, [{ name, pageIndices }]);
      if (result.length > 0) {
        const blob = new Blob([result[0].bytes], { type: 'application/pdf' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = result[0].name;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
      }
    } catch (err: any) {
      alert('PDF 분할 실패: ' + err.message);
    }
  };

  // 분할 프로세스 실행
  const handleSplitAll = async () => {
    if (!file) return;
    setIsSplitting(true);
    setError(null);

    try {
      const splits: { name: string; pageIndices: number[] }[] = [];

      if (splitMode === 'range') {
        for (const rule of rangeRules) {
          const indices = parsePageRange(rule.rangeStr, pageCount);
          if (indices.length > 0) {
            splits.push({
              name: rule.name,
              pageIndices: indices,
            });
          }
        }
      } else {
        // 북마크 분할 방식
        for (const bk of flatBookmarks) {
          if (checkedBookmarks[bk.title] && bk.calculatedPageIndices && bk.calculatedPageIndices.length > 0) {
            splits.push({
              name: bk.title.replace(/[\/\\:*?"<>|]/g, '_'), // 파일명 특수문자 제거
              pageIndices: bk.calculatedPageIndices,
            });
          }
        }
      }

      if (splits.length === 0) {
        throw new Error('분할할 수 있는 유효한 페이지 범위 또는 북마크가 선택되지 않았습니다.');
      }

      const results = await splitPdf(file, splits);

      if (results.length === 1) {
        // 파일이 1개만 생성되었으면 즉시 다운로드
        const blob = new Blob([results[0].bytes], { type: 'application/pdf' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = results[0].name;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
      } else {
        // 파일이 여러 개이면 ZIP으로 압축하여 다운로드
        const zip = new JSZip();
        results.forEach((res) => {
          zip.file(res.name, res.bytes);
        });

        const zipBlob = await zip.generateAsync({ type: 'blob' });
        const zipUrl = URL.createObjectURL(zipBlob);
        const a = document.createElement('a');
        a.href = zipUrl;
        a.download = `split_pdfs_${Date.now().toString().slice(-5)}.zip`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(zipUrl);
      }
    } catch (err: any) {
      console.error(err);
      setError(err.message || 'PDF 분할 처리 중 에러가 발생했습니다.');
    } finally {
      setIsSplitting(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-8" id="pdf-splitter-root">
      {/* 왼쪽: 파일 업로드 및 분석 */}
      <div className="lg:col-span-2 space-y-6">
        {!file ? (
          <div
            onDragOver={(e) => e.preventDefault()}
            onDrop={handleDrop}
            onClick={() => fileInputRef.current?.click()}
            className="border-2 border-dashed border-zinc-200 hover:border-naver rounded-2xl p-12 text-center cursor-pointer bg-white hover:bg-zinc-50/50 transition-colors duration-200 flex flex-col items-center justify-center group"
            id="splitter-dropzone"
          >
            <input
              type="file"
              ref={fileInputRef}
              onChange={handleFileChange}
              accept="application/pdf"
              className="hidden"
            />
            <div className="p-4 rounded-2xl bg-naver-light text-naver mb-4 group-hover:scale-110 transition-transform duration-200">
              <Upload className="w-8 h-8" />
            </div>
            <h3 className="text-lg font-medium text-zinc-900 mb-1">분할할 PDF 파일 업로드</h3>
            <p className="text-sm text-zinc-500 mb-3">드롭하거나 클릭하여 파일 선택</p>
            <div className="text-xs text-zinc-400 bg-zinc-50 px-3 py-1.5 rounded-lg border border-zinc-100">
              단일 PDF 파일만 지원합니다
            </div>
          </div>
        ) : (
          <div className="bg-white border border-zinc-100 rounded-2xl p-5 shadow-xs flex items-center justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <div className="p-3 bg-naver-light text-naver rounded-xl shrink-0">
                <FileText className="w-6 h-6" />
              </div>
              <div className="min-w-0">
                <h4 className="text-sm font-semibold text-zinc-800 truncate" title={file.name}>
                  {file.name}
                </h4>
                <div className="flex gap-3 text-xs text-zinc-500 mt-1">
                  <span>크기: {formatSize(file.size)}</span>
                  <span>•</span>
                  <span className="text-naver font-semibold">{pageCount}페이지</span>
                </div>
              </div>
            </div>
            <button
              onClick={() => setFile(null)}
              className="text-xs text-zinc-400 hover:text-rose-600 transition-colors shrink-0 bg-zinc-50 hover:bg-rose-50 px-3 py-2 rounded-lg border border-zinc-100"
            >
              파일 교체
            </button>
          </div>
        )}

        {isLoading && (
          <div className="p-8 bg-white border border-zinc-100 rounded-2xl flex flex-col items-center justify-center gap-3">
            <div className="w-8 h-8 border-3 border-naver border-t-transparent rounded-full animate-spin" />
            <span className="text-sm text-zinc-600 font-medium">PDF 파일에서 북마크 및 페이지 분석 중...</span>
          </div>
        )}

        {error && (
          <div className="p-4 bg-rose-50 text-rose-600 rounded-xl flex items-start gap-3 border border-rose-100 text-sm">
            <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
            <div>{error}</div>
          </div>
        )}

        {file && !isLoading && (
          <div className="space-y-6">
            {/* 상단 분할 모드 탭 */}
            <div className="flex bg-zinc-100/80 p-1.5 rounded-xl border border-zinc-200/50">
              <button
                type="button"
                onClick={() => setSplitMode('range')}
                className={`flex-1 py-2 px-4 rounded-lg text-sm font-medium transition-all flex items-center justify-center gap-2 ${
                  splitMode === 'range'
                    ? 'bg-white text-zinc-900 shadow-xs'
                    : 'text-zinc-600 hover:text-zinc-900'
                }`}
              >
                <Layers className="w-4 h-4" />
                페이지 범위로 분할
              </button>
              <button
                type="button"
                onClick={() => setSplitMode('bookmark')}
                disabled={flatBookmarks.length === 0}
                className={`flex-1 py-2 px-4 rounded-lg text-sm font-medium transition-all flex items-center justify-center gap-2 ${
                  flatBookmarks.length === 0
                    ? 'opacity-40 cursor-not-allowed text-zinc-400'
                    : splitMode === 'bookmark'
                    ? 'bg-white text-zinc-900 shadow-xs'
                    : 'text-zinc-600 hover:text-zinc-900'
                }`}
                title={flatBookmarks.length === 0 ? '북마크가 포함되지 않은 PDF 파일입니다' : '북마크 기준으로 분할'}
              >
                <Bookmark className="w-4 h-4" />
                북마크로 분할
                {flatBookmarks.length > 0 && (
                  <span className="bg-naver-light text-naver-dark text-[10px] px-1.5 py-0.5 rounded-full font-bold">
                    {flatBookmarks.length}
                  </span>
                )}
              </button>
            </div>

            {/* 페이지 범위 설정 뷰 */}
            {splitMode === 'range' && (
              <div className="bg-white border border-zinc-100 rounded-2xl p-6 space-y-4 shadow-xs">
                <div className="flex justify-between items-center pb-2 border-b border-zinc-50">
                  <div>
                    <h4 className="font-semibold text-zinc-800">페이지 범위 규칙</h4>
                    <p className="text-xs text-zinc-500 mt-0.5">원하는 분할 파일 이름과 페이지 범위를 각각 지정할 수 있습니다.</p>
                  </div>
                  <button
                    onClick={addRangeRule}
                    className="flex items-center gap-1.5 text-xs text-naver hover:bg-naver-light border border-naver-light bg-white py-1.5 px-3 rounded-lg font-medium transition-all"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    규칙 추가
                  </button>
                </div>

                <div className="space-y-3" id="range-rules-container">
                  <AnimatePresence initial={false}>
                    {rangeRules.map((rule, idx) => {
                      const activePages = parsePageRange(rule.rangeStr, pageCount);
                      const isValid = activePages.length > 0;

                      return (
                        <motion.div
                          key={rule.id}
                          initial={{ opacity: 0, height: 0 }}
                          animate={{ opacity: 1, height: 'auto' }}
                          exit={{ opacity: 0, height: 0 }}
                          className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 p-3.5 bg-zinc-50/50 border border-zinc-100 rounded-xl hover:border-zinc-200 transition-colors"
                        >
                          {/* 파일명 입력 */}
                          <div className="flex-1 min-w-0">
                            <label className="text-[11px] font-bold text-zinc-400 block uppercase mb-1">분할 파일명</label>
                            <input
                              type="text"
                              value={rule.name}
                              onChange={(e) => updateRangeRule(rule.id, 'name', e.target.value)}
                              className="w-full bg-white border border-zinc-200 rounded-lg px-3 py-2 text-sm text-zinc-800 focus:outline-naver"
                              placeholder="파일명 입력"
                            />
                          </div>

                          {/* 페이지 범위 입력 */}
                          <div className="sm:w-44">
                            <label className="text-[11px] font-bold text-zinc-400 block uppercase mb-1">
                              페이지 범위 <span className="font-mono text-zinc-400">(예: 1-3, 5)</span>
                            </label>
                            <input
                              type="text"
                              value={rule.rangeStr}
                              onChange={(e) => updateRangeRule(rule.id, 'rangeStr', e.target.value)}
                              className="w-full bg-white border border-zinc-200 rounded-lg px-3 py-2 text-sm font-mono text-zinc-800 focus:outline-naver"
                              placeholder="예: 1-3, 5"
                            />
                          </div>

                          {/* 상태 배치 및 개별 다운로드 */}
                          <div className="flex items-center gap-2 self-end sm:self-center">
                            <div className="text-center min-w-[70px]">
                              {isValid ? (
                                <span className="inline-block text-[10px] font-bold bg-green-50 text-green-700 px-2 py-1 rounded border border-green-100">
                                  {activePages.length}페이지 매핑
                                </span>
                              ) : (
                                <span className="inline-block text-[10px] font-bold bg-zinc-100 text-zinc-400 px-2 py-1 rounded">
                                  범위 비어있음
                                </span>
                              )}
                            </div>

                            <button
                              onClick={() => handleSplitSingle(rule.name, rule.rangeStr)}
                              disabled={!isValid}
                              className={`p-2 rounded-lg border transition-all ${
                                isValid
                                  ? 'bg-white text-zinc-600 hover:text-naver hover:border-naver-light hover:shadow-xs'
                                  : 'text-zinc-300 border-zinc-100 cursor-not-allowed'
                              }`}
                              title="이 규칙만 다운로드"
                            >
                              <Download className="w-4 h-4" />
                            </button>

                            <button
                              onClick={() => removeRangeRule(rule.id)}
                              disabled={rangeRules.length === 1}
                              className={`p-2 rounded-lg border transition-all ${
                                rangeRules.length === 1
                                  ? 'text-zinc-300 border-zinc-100 cursor-not-allowed'
                                  : 'bg-white border-zinc-100 hover:border-rose-200 text-zinc-400 hover:text-rose-600'
                              }`}
                              title="삭제"
                            >
                              <X className="w-4 h-4" />
                            </button>
                          </div>
                        </motion.div>
                      );
                    })}
                  </AnimatePresence>
                </div>
              </div>
            )}

            {/* 북마크 목록 뷰 */}
            {splitMode === 'bookmark' && (
              <div className="bg-white border border-zinc-100 rounded-2xl p-6 space-y-4 shadow-xs">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-zinc-50">
                  <div>
                    <h4 className="font-semibold text-zinc-800">북마크 기반 분할 목록</h4>
                    <p className="text-xs text-zinc-500 mt-0.5">
                      북마크를 기준으로 문서 범위가 자동으로 산출되었습니다. 저장할 책갈피를 지정하세요.
                    </p>
                  </div>
                  <div className="flex gap-1.5 shrink-0">
                    <button
                      onClick={() => toggleAllBookmarks(true)}
                      className="text-xs bg-zinc-50 border border-zinc-200 text-zinc-600 hover:bg-zinc-100 px-2.5 py-1.5 rounded-lg font-medium transition-all"
                    >
                      전체 선택
                    </button>
                    <button
                      onClick={() => toggleAllBookmarks(false)}
                      className="text-xs bg-zinc-50 border border-zinc-200 text-zinc-600 hover:bg-zinc-100 px-2.5 py-1.5 rounded-lg font-medium transition-all"
                    >
                      전체 해제
                    </button>
                  </div>
                </div>

                <div className="space-y-2 max-h-[400px] overflow-y-auto pr-1" id="bookmarks-list-container">
                  {flatBookmarks.map((bk) => {
                    const isChecked = !!checkedBookmarks[bk.title];
                    return (
                      <div
                        key={bk.title}
                        onClick={() => toggleBookmark(bk.title)}
                        className={`p-3.5 rounded-xl border flex items-center justify-between gap-4 cursor-pointer transition-all duration-200 ${
                          isChecked
                            ? 'border-naver-light bg-naver-light/20 shadow-2xs'
                            : 'border-zinc-100 hover:border-zinc-200 bg-white'
                        }`}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <button type="button" className={`p-1 rounded ${isChecked ? 'text-naver' : 'text-zinc-400'}`}>
                            {isChecked ? (
                              <CheckSquare className="w-5 h-5 shrink-0" />
                            ) : (
                              <Square className="w-5 h-5 shrink-0" />
                            )}
                          </button>
                          
                          <div className="min-w-0">
                            <span className={`text-sm font-medium block truncate ${isChecked ? 'text-green-950 font-semibold' : 'text-zinc-700'}`}>
                              {bk.title}
                            </span>
                            <span className="text-[11px] text-zinc-400 block mt-0.5 font-mono">
                              시작 페이지: {bk.pageIndex + 1}
                            </span>
                          </div>
                        </div>

                        <div className="flex items-center gap-3 shrink-0">
                          <span className="text-xs font-mono font-medium bg-zinc-100 text-zinc-600 border border-zinc-200/50 px-2.5 py-1 rounded-lg">
                            {bk.calculatedRangeStr} ({bk.calculatedPageIndices?.length}p)
                          </span>
                          
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              handleSplitSingle(bk.title, bk.calculatedRangeStr || '');
                            }}
                            className="p-1.5 hover:bg-zinc-100 text-zinc-500 hover:text-naver rounded-lg border border-transparent hover:border-zinc-200 transition-all bg-white shadow-3xs"
                            title="이 챕터만 다운로드"
                          >
                            <Download className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* 오른쪽: 실행 및 개요 */}
      <div className="space-y-6">
        <div className="bg-white border border-zinc-100 rounded-2xl p-6 shadow-sm space-y-6">
          <h3 className="font-semibold text-zinc-900 border-b border-zinc-100 pb-4">분할 요약</h3>

          {file ? (
            <div className="space-y-4">
              {splitMode === 'range' ? (
                <div className="space-y-3">
                  <div className="flex justify-between text-sm">
                    <span className="text-zinc-500">생성될 파일 수</span>
                    <span className="font-bold text-zinc-800">
                      {rangeRules.filter((r) => parsePageRange(r.rangeStr, pageCount).length > 0).length}개
                    </span>
                  </div>
                  <div className="flex justify-between text-sm">
                    <span className="text-zinc-500">분할 방식</span>
                    <span className="font-semibold text-naver">사용자 지정 범위</span>
                  </div>
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="flex justify-between text-sm">
                    <span className="text-zinc-500">생성될 파일 수</span>
                    <span className="font-bold text-zinc-800">
                      {Object.values(checkedBookmarks).filter(Boolean).length}개
                    </span>
                  </div>
                  <div className="flex justify-between text-sm">
                    <span className="text-zinc-500">선택된 챕터 수</span>
                    <span className="font-semibold text-naver">
                      {Object.values(checkedBookmarks).filter(Boolean).length} / {flatBookmarks.length}
                    </span>
                  </div>
                </div>
              )}

              <div className="p-4 bg-zinc-50 rounded-xl border border-zinc-100 flex gap-2.5 text-xs text-zinc-500 leading-relaxed">
                <Info className="w-4 h-4 shrink-0 text-zinc-400 mt-0.5" />
                <p>
                  분할된 파일이 2개 이상일 경우, 파일들이 포함된 하나의 ZIP 압축 파일(`.zip`) 형태로 다운로드됩니다.
                </p>
              </div>

              {/* 실행 버튼 */}
              <button
                onClick={handleSplitAll}
                disabled={isSplitting}
                className={`w-full py-3.5 px-4 rounded-xl font-medium text-white flex items-center justify-center gap-2 shadow-sm transition-all duration-200 ${
                  isSplitting
                    ? 'bg-naver-light text-white cursor-wait'
                    : 'bg-naver hover:bg-naver-dark hover:shadow-naver/10 active:scale-[0.98]'
                }`}
              >
                {isSplitting ? (
                  <>
                    <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                    PDF 분할 중...
                  </>
                ) : (
                  <>
                    <Download className="w-5 h-5" />
                    분할 파일 다운로드
                  </>
                )}
              </button>
            </div>
          ) : (
            <div className="text-center py-8 text-zinc-400 text-sm">
              <p>PDF 파일을 먼저 업로드해 주세요.</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
