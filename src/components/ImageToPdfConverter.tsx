import React, { useState, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Upload, FileImage, X, ArrowUp, ArrowDown, Download, AlertCircle, Image as ImageIcon } from 'lucide-react';
import { ImageItem } from '../types';
import { mergeImagesToPdf } from '../utils/pdfUtils';

export default function ImageToPdfConverter() {
  const [images, setImages] = useState<ImageItem[]>([]);
  const [pageSize, setPageSize] = useState<'fit' | 'a4_portrait' | 'a4_landscape'>('fit');
  const [margin, setMargin] = useState<number>(20);
  const [isGenerating, setIsGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFiles = (files: FileList | null) => {
    if (!files) return;
    setError(null);

    const validFiles: ImageItem[] = [];
    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      const ext = file.name.split('.').pop()?.toLowerCase();
      if (file.type.startsWith('image/') || ext === 'jpg' || ext === 'jpeg' || ext === 'png') {
        const item: ImageItem = {
          id: `${Date.now()}-${Math.random()}`,
          file,
          name: file.name,
          size: file.size,
          url: URL.createObjectURL(file),
        };
        validFiles.push(item);
      } else {
        setError('JPG 또는 PNG 이미지 파일만 업로드할 수 있습니다.');
      }
    }

    if (validFiles.length > 0) {
      setImages((prev) => [...prev, ...validFiles]);
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    handleFiles(e.dataTransfer.files);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    handleFiles(e.target.files);
  };

  const removeImage = (id: string, url: string) => {
    URL.revokeObjectURL(url);
    setImages((prev) => prev.filter((img) => img.id !== id));
  };

  const moveImage = (index: number, direction: 'up' | 'down') => {
    const newImages = [...images];
    const targetIndex = direction === 'up' ? index - 1 : index + 1;

    if (targetIndex >= 0 && targetIndex < images.length) {
      const temp = newImages[index];
      newImages[index] = newImages[targetIndex];
      newImages[targetIndex] = temp;
      setImages(newImages);
    }
  };

  const formatSize = (bytes: number) => {
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i];
  };

  const handleGeneratePdf = async () => {
    if (images.length === 0) return;
    setIsGenerating(true);
    setError(null);

    try {
      const bytes = await mergeImagesToPdf(images, pageSize, margin);
      const blob = new Blob([bytes], { type: 'application/pdf' });
      const downloadUrl = URL.createObjectURL(blob);
      
      const a = document.createElement('a');
      a.href = downloadUrl;
      a.download = `converted_images_${Date.now().toString().slice(-5)}.pdf`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      
      URL.revokeObjectURL(downloadUrl);
    } catch (err: any) {
      console.error(err);
      setError('PDF 변환 도중 오류가 발생했습니다: ' + (err.message || err));
    } finally {
      setIsGenerating(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-8" id="image-to-pdf-root">
      {/* 왼쪽: 이미지 올리기 & 리스트 */}
      <div className="lg:col-span-2 space-y-6">
        <div
          onDragOver={(e) => e.preventDefault()}
          onDrop={handleDrop}
          onClick={() => fileInputRef.current?.click()}
          className="border-2 border-dashed border-zinc-200 hover:border-naver rounded-2xl p-10 text-center cursor-pointer bg-white hover:bg-zinc-50/50 transition-colors duration-200 flex flex-col items-center justify-center group"
          id="image-dropzone"
        >
          <input
            type="file"
            ref={fileInputRef}
            onChange={handleFileChange}
            multiple
            accept="image/png, image/jpeg, image/jpg"
            className="hidden"
          />
          <div className="p-4 rounded-2xl bg-naver-light text-naver mb-4 group-hover:scale-110 transition-transform duration-200">
            <Upload className="w-8 h-8" />
          </div>
          <h3 className="text-lg font-medium text-zinc-900 mb-1">여기에 이미지 파일 드롭하기</h3>
          <p className="text-sm text-zinc-500 mb-3">또는 클릭하여 기기에서 선택</p>
          <div className="flex gap-2 text-xs text-zinc-400 bg-zinc-50 px-3 py-1.5 rounded-lg border border-zinc-100">
            <span>PNG, JPG, JPEG</span>
            <span>•</span>
            <span>다중 선택 가능</span>
          </div>
        </div>

        {error && (
          <div className="p-4 bg-rose-50 text-rose-600 rounded-xl flex items-start gap-3 border border-rose-100 text-sm">
            <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
            <div>{error}</div>
          </div>
        )}

        {images.length > 0 && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h4 className="font-semibold text-zinc-800 flex items-center gap-2">
                <ImageIcon className="w-5 h-5 text-zinc-500" />
                선택된 이미지 목록 <span className="text-naver text-sm font-medium">({images.length}개)</span>
              </h4>
              <button
                onClick={() => {
                  images.forEach(img => URL.revokeObjectURL(img.url));
                  setImages([]);
                }}
                className="text-xs text-zinc-500 hover:text-rose-600 transition-colors"
              >
                전체 삭제
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4" id="image-list-grid">
              <AnimatePresence>
                {images.map((img, index) => (
                  <motion.div
                    key={img.id}
                    layout
                    initial={{ opacity: 0, scale: 0.95 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.95 }}
                    className="p-3 bg-white border border-zinc-100 rounded-xl shadow-xs flex items-center gap-3 relative group"
                  >
                    <div className="w-16 h-16 rounded-lg overflow-hidden bg-zinc-100 shrink-0 border border-zinc-200">
                      <img src={img.url} alt={img.name} className="w-full h-full object-cover" />
                    </div>
                    
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium text-zinc-800 truncate" title={img.name}>
                        {img.name}
                      </p>
                      <p className="text-xs text-zinc-500">{formatSize(img.size)}</p>
                      <div className="flex gap-2 mt-1">
                        <span className="text-[10px] bg-zinc-100 text-zinc-600 px-1.5 py-0.5 rounded-sm font-semibold">
                          PAGE {index + 1}
                        </span>
                      </div>
                    </div>

                    <div className="flex flex-col gap-1 shrink-0">
                      <button
                        onClick={() => moveImage(index, 'up')}
                        disabled={index === 0}
                        className="p-1 hover:bg-zinc-100 rounded disabled:opacity-30 disabled:hover:bg-transparent text-zinc-500 transition-colors"
                        title="위로 이동"
                      >
                        <ArrowUp className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => moveImage(index, 'down')}
                        disabled={index === images.length - 1}
                        className="p-1 hover:bg-zinc-100 rounded disabled:opacity-30 disabled:hover:bg-transparent text-zinc-500 transition-colors"
                        title="아래로 이동"
                      >
                        <ArrowDown className="w-4 h-4" />
                      </button>
                    </div>

                    <button
                      onClick={() => removeImage(img.id, img.url)}
                      className="absolute top-2 right-2 p-1 bg-white hover:bg-rose-50 text-zinc-400 hover:text-rose-600 border border-zinc-100 rounded-full shadow-sm opacity-0 group-hover:opacity-100 transition-opacity duration-200"
                      title="삭제"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </motion.div>
                ))}
              </AnimatePresence>
            </div>
          </div>
        )}
      </div>

      {/* 오른쪽: 변환 설정 및 다운로드 */}
      <div className="space-y-6">
        <div className="bg-white border border-zinc-100 rounded-2xl p-6 shadow-sm space-y-6">
          <h3 className="font-semibold text-zinc-900 border-b border-zinc-100 pb-4">변환 설정</h3>
          
          {/* 페이지 크기 설정 */}
          <div className="space-y-2">
            <label className="text-sm font-medium text-zinc-700 block">용지 크기 설정</label>
            <div className="grid grid-cols-1 gap-2">
              <button
                type="button"
                onClick={() => setPageSize('fit')}
                className={`py-2.5 px-4 rounded-xl text-left border text-sm font-medium transition-all ${
                  pageSize === 'fit'
                    ? 'border-naver bg-naver-light/50 text-naver-dark ring-2 ring-naver/10'
                    : 'border-zinc-200 hover:border-zinc-300 text-zinc-700 bg-white'
                }`}
              >
                이미지 크기에 맞춤 (여백 없음)
              </button>
              <button
                type="button"
                onClick={() => setPageSize('a4_portrait')}
                className={`py-2.5 px-4 rounded-xl text-left border text-sm font-medium transition-all ${
                  pageSize === 'a4_portrait'
                    ? 'border-naver bg-naver-light/50 text-naver-dark ring-2 ring-naver/10'
                    : 'border-zinc-200 hover:border-zinc-300 text-zinc-700 bg-white'
                }`}
              >
                A4 세로 (비율 유지 맞춤)
              </button>
              <button
                type="button"
                onClick={() => setPageSize('a4_landscape')}
                className={`py-2.5 px-4 rounded-xl text-left border text-sm font-medium transition-all ${
                  pageSize === 'a4_landscape'
                    ? 'border-naver bg-naver-light/50 text-naver-dark ring-2 ring-naver/10'
                    : 'border-zinc-200 hover:border-zinc-300 text-zinc-700 bg-white'
                }`}
              >
                A4 가로 (비율 유지 맞춤)
              </button>
            </div>
          </div>

          {/* 여백 설정 (A4 전용) */}
          {pageSize !== 'fit' && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              className="space-y-2"
            >
              <div className="flex justify-between items-center text-sm">
                <span className="font-medium text-zinc-700">여백 크기 설정</span>
                <span className="text-naver font-mono font-medium">{margin}px</span>
              </div>
              <input
                type="range"
                min="0"
                max="50"
                value={margin}
                onChange={(e) => setMargin(Number(e.target.value))}
                className="w-full accent-naver h-1.5 bg-zinc-100 rounded-lg cursor-pointer"
              />
              <div className="flex justify-between text-[11px] text-zinc-400">
                <span>여백 없음 (0px)</span>
                <span>최대 (50px)</span>
              </div>
            </motion.div>
          )}

          {/* 정보 요약 */}
          <div className="p-4 bg-zinc-50 rounded-xl border border-zinc-100 space-y-2 text-xs text-zinc-600">
            <div className="flex justify-between">
              <span>총 이미지 개수</span>
              <span className="font-semibold text-zinc-900">{images.length}개</span>
            </div>
            <div className="flex justify-between">
              <span>용지 크기</span>
              <span className="font-semibold text-zinc-900">
                {pageSize === 'fit' ? '이미지 맞춤' : pageSize === 'a4_portrait' ? 'A4 세로' : 'A4 가로'}
              </span>
            </div>
            {pageSize !== 'fit' && (
              <div className="flex justify-between">
                <span>적용 여백</span>
                <span className="font-semibold text-zinc-900">{margin}px</span>
              </div>
            )}
          </div>

          {/* 생성 버튼 */}
          <button
            onClick={handleGeneratePdf}
            disabled={images.length === 0 || isGenerating}
            className={`w-full py-3.5 px-4 rounded-xl font-medium text-white flex items-center justify-center gap-2 shadow-sm transition-all duration-200 ${
              images.length === 0
                ? 'bg-zinc-200 text-zinc-400 cursor-not-allowed shadow-none'
                : isGenerating
                ? 'bg-naver-light text-white cursor-wait'
                : 'bg-naver hover:bg-naver-dark hover:shadow-naver/10 active:scale-[0.98]'
            }`}
          >
            {isGenerating ? (
              <>
                <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                PDF 생성 중...
              </>
            ) : (
              <>
                <Download className="w-5 h-5" />
                하나의 PDF 파일로 합치기
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
