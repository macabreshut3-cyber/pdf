import React, { useState, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Upload, FileText, X, ArrowUp, ArrowDown, Download, AlertCircle, Cloud, Save } from 'lucide-react';
import { MergeItem } from '../types';
import { getPdfPageCount, mergePdfs } from '../utils/pdfUtils';
import { createPicker, downloadFileFromDrive, saveFileToDrive, ensureFolderExists } from '../utils/googleDrive';
import { getAccessToken } from '../utils/firebaseAuth';

export default function PdfMerger() {
  const [pdfs, setPdfs] = useState<MergeItem[]>([]);
  const [isMerging, setIsMerging] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loadingFile, setLoadingFile] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFiles = async (files: FileList | null) => {
    if (!files) return;
    setError(null);

    const validFiles: MergeItem[] = [];
    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      if (file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf')) {
        setLoadingFile(file.name);
        try {
          const pageCount = await getPdfPageCount(file);
          const item: MergeItem = {
            id: `${Date.now()}-${Math.random()}`,
            file,
            name: file.name,
            size: file.size,
            pageCount,
          };
          validFiles.push(item);
          
          // Auto-save to Google Drive
          getAccessToken().then(async (token) => {
            if (token) {
              const folderId = await ensureFolderExists('myPDFHWP');
              await saveFileToDrive(file, file.name, file.type || 'application/pdf', folderId);
              console.log('Automatically saved to Drive:', file.name);
            }
          }).catch(err => console.error('Auto-save error', err));
          
        } catch (err: any) {
          console.error(err);
          setError(`"${file.name}" 파일을 분석하는 도중 오류가 발생했습니다. 손상되었거나 암호화된 PDF일 수 있습니다.`);
        }
      } else {
        setError('PDF 파일만 합칠 수 있습니다.');
      }
    }
    setLoadingFile(null);

    if (validFiles.length > 0) {
      setPdfs((prev) => [...prev, ...validFiles]);
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    handleFiles(e.dataTransfer.files);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    handleFiles(e.target.files);
  };

  const removePdf = (id: string) => {
    setPdfs((prev) => prev.filter((pdf) => pdf.id !== id));
  };

  const movePdf = (index: number, direction: 'up' | 'down') => {
    const newPdfs = [...pdfs];
    const targetIndex = direction === 'up' ? index - 1 : index + 1;

    if (targetIndex >= 0 && targetIndex < pdfs.length) {
      const temp = newPdfs[index];
      newPdfs[index] = newPdfs[targetIndex];
      newPdfs[targetIndex] = temp;
      setPdfs(newPdfs);
    }
  };

  const formatSize = (bytes: number) => {
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i];
  };

  const handleMergePdf = async () => {
    if (pdfs.length < 2) {
      setError('병합하려면 최소 2개 이상의 PDF 파일이 필요합니다.');
      return;
    }
    setIsMerging(true);
    setError(null);

    try {
      const bytes = await mergePdfs(pdfs);
      const blob = new Blob([bytes], { type: 'application/pdf' });
      const downloadUrl = URL.createObjectURL(blob);
      
      const a = document.createElement('a');
      a.href = downloadUrl;
      a.download = `merged_document_${Date.now().toString().slice(-5)}.pdf`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      
      URL.revokeObjectURL(downloadUrl);
    } catch (err: any) {
      console.error(err);
      setError('PDF 병합 도중 오류가 발생했습니다: ' + (err.message || err));
    } finally {
      setIsMerging(false);
    }
  };

  const handleLoadFromDrive = async (e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      await createPicker(async (fileId, name) => {
        setLoadingFile(name);
        try {
          const buffer = await downloadFileFromDrive(fileId);
          const blob = new Blob([buffer]);
          const driveFile = new File([blob], name, { type: blob.type || 'application/pdf' });
          
          const pageCount = await getPdfPageCount(driveFile);
          const item: MergeItem = {
            id: `${Date.now()}-${Math.random()}`,
            file: driveFile,
            name: driveFile.name,
            size: driveFile.size,
            pageCount,
          };
          setPdfs((prev) => [...prev, item]);
        } catch (err: any) {
          setError('드라이브에서 파일 로드 실패: ' + err.message);
        } finally {
          setLoadingFile(null);
        }
      });
    } catch (err: any) {
      setError('드라이브 피커 로드 실패: ' + err.message);
    }
  };

  const handleSaveToDrive = async () => {
    if (pdfs.length < 2) {
      setError('병합하려면 최소 2개 이상의 PDF 파일이 필요합니다.');
      return;
    }
    setIsMerging(true);
    setError(null);

    try {
      const bytes = await mergePdfs(pdfs);
      const blob = new Blob([bytes], { type: 'application/pdf' });
      const newName = `merged_document_${Date.now().toString().slice(-5)}.pdf`;
      
      const folderId = await ensureFolderExists('myPDFHWP');
      await saveFileToDrive(blob, newName, 'application/pdf', folderId);
      alert('구글 드라이브에 성공적으로 저장되었습니다!');
    } catch (err: any) {
      console.error(err);
      setError('구글 드라이브 저장 중 오류 발생: ' + (err.message || err));
    } finally {
      setIsMerging(false);
    }
  };

  const totalPages = pdfs.reduce((acc, curr) => acc + curr.pageCount, 0);
  const totalSize = pdfs.reduce((acc, curr) => acc + curr.size, 0);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-8" id="pdf-merger-root">
      {/* 왼쪽: PDF 올리기 & 리스트 */}
      <div className="lg:col-span-2 space-y-6">
        <div
          onDragOver={(e) => e.preventDefault()}
          onDrop={handleDrop}
          onClick={() => fileInputRef.current?.click()}
          className="border-2 border-dashed border-zinc-200 hover:border-naver rounded-2xl p-10 text-center cursor-pointer bg-white hover:bg-zinc-50/50 transition-colors duration-200 flex flex-col items-center justify-center group"
          id="pdf-dropzone"
        >
          <input
            type="file"
            ref={fileInputRef}
            onChange={handleFileChange}
            multiple
            accept="application/pdf"
            className="hidden"
          />
          <div className="p-4 rounded-2xl bg-naver-light text-naver mb-4 group-hover:scale-110 transition-transform duration-200">
            <Upload className="w-8 h-8" />
          </div>
          <h3 className="text-lg font-medium text-zinc-900 mb-1">여기에 PDF 파일 드롭하기</h3>
          <p className="text-sm text-zinc-500 mb-3">또는 클릭하여 기기에서 선택</p>
          <div className="flex gap-4 mt-6">
            <button
              onClick={(e) => {
                e.stopPropagation();
                fileInputRef.current?.click();
              }}
              className="px-6 py-2.5 bg-naver text-white font-medium rounded-xl hover:bg-naver-dark transition-colors"
            >
              내 PC에서 열기
            </button>
            <button
              onClick={handleLoadFromDrive}
              className="px-6 py-2.5 bg-white border border-zinc-200 text-zinc-700 font-medium rounded-xl hover:bg-zinc-50 transition-colors flex items-center gap-2"
            >
              <Cloud className="w-5 h-5 text-naver" />
              Google Drive에서 열기
            </button>
          </div>
        </div>

        {loadingFile && (
          <div className="p-4 bg-zinc-50 border border-zinc-100 rounded-xl flex items-center justify-center gap-3 text-sm text-zinc-600">
            <div className="w-4 h-4 border-2 border-naver border-t-transparent rounded-full animate-spin" />
            <span>&quot;{loadingFile}&quot; 분석 중...</span>
          </div>
        )}

        {error && (
          <div className="p-4 bg-rose-50 text-rose-600 rounded-xl flex items-start gap-3 border border-rose-100 text-sm">
            <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
            <div>{error}</div>
          </div>
        )}

        {pdfs.length > 0 && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h4 className="font-semibold text-zinc-800 flex items-center gap-2">
                <FileText className="w-5 h-5 text-zinc-500" />
                선택된 PDF 파일 목록 <span className="text-naver text-sm font-medium">({pdfs.length}개)</span>
              </h4>
              <button
                onClick={() => setPdfs([])}
                className="text-xs text-zinc-500 hover:text-rose-600 transition-colors"
              >
                전체 삭제
              </button>
            </div>

            <div className="space-y-3" id="pdf-list-stack">
              <AnimatePresence>
                {pdfs.map((pdf, index) => (
                  <motion.div
                    key={pdf.id}
                    layout
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -10 }}
                    className="p-4 bg-white border border-zinc-100 rounded-xl shadow-xs flex items-center gap-4 relative group hover:border-zinc-200 transition-all duration-200"
                  >
                    <div className="p-3 bg-rose-50 text-rose-600 rounded-xl">
                      <FileText className="w-6 h-6" />
                    </div>
                    
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold text-zinc-800 truncate" title={pdf.name}>
                        {pdf.name}
                      </p>
                      <div className="flex gap-3 text-xs text-zinc-500 mt-1">
                        <span>파일 크기: {formatSize(pdf.size)}</span>
                        <span>•</span>
                        <span className="text-naver font-semibold">{pdf.pageCount}페이지</span>
                      </div>
                    </div>

                    <div className="flex gap-1 shrink-0 bg-zinc-50 p-1 rounded-lg border border-zinc-100">
                      <button
                        onClick={() => movePdf(index, 'up')}
                        disabled={index === 0}
                        className="p-1.5 hover:bg-white hover:shadow-xs rounded disabled:opacity-30 disabled:hover:bg-transparent text-zinc-600 transition-all"
                        title="위로 이동"
                      >
                        <ArrowUp className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => movePdf(index, 'down')}
                        disabled={index === pdfs.length - 1}
                        className="p-1.5 hover:bg-white hover:shadow-xs rounded disabled:opacity-30 disabled:hover:bg-transparent text-zinc-600 transition-all"
                        title="아래로 이동"
                      >
                        <ArrowDown className="w-4 h-4" />
                      </button>
                    </div>

                    <button
                      onClick={() => removePdf(pdf.id)}
                      className="p-1.5 hover:bg-rose-50 text-zinc-400 hover:text-rose-600 rounded-lg transition-colors ml-2"
                      title="삭제"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </motion.div>
                ))}
              </AnimatePresence>
            </div>
          </div>
        )}
      </div>

      {/* 오른쪽: 병합 요약 및 실행 */}
      <div className="space-y-6">
        <div className="bg-white border border-zinc-100 rounded-2xl p-6 shadow-sm space-y-6">
          <h3 className="font-semibold text-zinc-900 border-b border-zinc-100 pb-4">병합 요약</h3>

          {/* 상태 요약 */}
          <div className="space-y-3">
            <div className="flex justify-between items-center py-2 border-b border-zinc-50 text-sm">
              <span className="text-zinc-500">총 파일 개수</span>
              <span className="font-semibold text-zinc-800">{pdfs.length}개</span>
            </div>
            <div className="flex justify-between items-center py-2 border-b border-zinc-50 text-sm">
              <span className="text-zinc-500">총 페이지 수</span>
              <span className="font-bold text-naver">{totalPages}페이지</span>
            </div>
            <div className="flex justify-between items-center py-2 border-b border-zinc-50 text-sm">
              <span className="text-zinc-500">총 파일 용량</span>
              <span className="font-semibold text-zinc-800">{formatSize(totalSize)}</span>
            </div>
          </div>

          <div className="p-4 bg-zinc-50 rounded-xl border border-zinc-100 text-xs text-zinc-500 leading-relaxed">
            <p>※ 리스트에 추가된 위에서 아래의 순서대로 PDF가 병합됩니다. 화살표 버튼을 통해 순서를 조절할 수 있습니다.</p>
          </div>

          {/* 병합 버튼 */}
          <div className="space-y-3">
            <button
              onClick={handleMergePdf}
              disabled={pdfs.length < 2 || isMerging}
              className={`w-full py-3.5 px-4 rounded-xl font-medium text-white flex items-center justify-center gap-2 shadow-sm transition-all duration-200 ${
                pdfs.length < 2
                  ? 'bg-zinc-200 text-zinc-400 cursor-not-allowed shadow-none'
                  : isMerging
                  ? 'bg-naver-light text-white cursor-wait'
                  : 'bg-naver hover:bg-naver-dark hover:shadow-naver/10 active:scale-[0.98]'
              }`}
            >
              {isMerging ? (
                <>
                  <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  PDF 병합 중...
                </>
              ) : (
                <>
                  <Download className="w-5 h-5" />
                  여러 PDF 파일 병합하여 다운로드
                </>
              )}
            </button>
            <button
              onClick={handleSaveToDrive}
              disabled={pdfs.length < 2 || isMerging}
              className={`w-full py-3.5 px-4 rounded-xl font-medium flex items-center justify-center gap-2 transition-all duration-200 ${
                pdfs.length < 2
                  ? 'bg-zinc-100 text-zinc-400 border border-zinc-200 cursor-not-allowed'
                  : isMerging
                  ? 'bg-zinc-100 text-zinc-400 border border-zinc-200 cursor-wait'
                  : 'bg-white border border-zinc-200 text-zinc-700 hover:bg-zinc-50 active:scale-[0.98]'
              }`}
            >
              <Cloud className="w-5 h-5 text-naver" />
              병합본을 Google Drive에 저장
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
