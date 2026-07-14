import React, { useState, useRef } from 'react';
import { Upload, FileText, AlertCircle, Unlock, KeyRound } from 'lucide-react';
import { ensureFolderExists, saveFileToDrive } from '../utils/googleDrive';
import { getAccessToken } from '../utils/firebaseAuth';

declare global {
  interface Window {
    QPDF: any;
  }
}

export default function PdfUnlocker() {
  const [file, setFile] = useState<File | null>(null);
  const [password, setPassword] = useState('');
  const [isProcessing, setIsProcessing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFile = async (selectedFile: File) => {
    if (selectedFile.type !== 'application/pdf' && !selectedFile.name.toLowerCase().endsWith('.pdf')) {
      setError('PDF 파일만 업로드할 수 있습니다.');
      return;
    }
    setError(null);
    setFile(selectedFile);
    setPassword('');

    // Auto-save to Google Drive
    getAccessToken().then(async (token) => {
      if (token) {
        const folderId = await ensureFolderExists('myPDFHWP');
        await saveFileToDrive(selectedFile, selectedFile.name, 'application/pdf', folderId);
        console.log('Automatically saved to Drive:', selectedFile.name);
      }
    }).catch(err => console.error('Auto-save error', err));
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

  const formatSize = (bytes: number) => {
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i];
  };

  const handleUnlock = async () => {
    if (!file) return;
    setIsProcessing(true);
    setError(null);

    try {
      const arrayBuffer = await file.arrayBuffer();
      
      window.QPDF({
        logger: console.log,
        ready: function (qpdf: any) {
          qpdf.save('input.pdf', arrayBuffer);
          const args = ['--decrypt'];
          if (password) {
            args.push('--password', password);
          }
          args.push('--', 'input.pdf', 'output.pdf');
          
          qpdf.execute(args, function(err: any) {
            if (err) {
              if (err.message && err.message.includes('invalid password')) {
                setError('비밀번호가 올바르지 않습니다.');
              } else {
                setError('오류: ' + (err.message || '잠금을 해제할 수 없습니다. (비밀번호를 확인해주세요)'));
              }
              setIsProcessing(false);
            } else {
              qpdf.load('output.pdf', function (loadErr: any, outBuffer: ArrayBuffer) {
                if (loadErr) {
                  setError('출력 파일을 로드할 수 없습니다: ' + loadErr.message);
                } else {
                  const blob = new Blob([outBuffer], { type: 'application/pdf' });
                  const downloadUrl = URL.createObjectURL(blob);
                  
                  const a = document.createElement('a');
                  a.href = downloadUrl;
                  const newName = file.name.replace(/\.pdf$/i, '') + '_unlocked.pdf';
                  a.download = newName;
                  document.body.appendChild(a);
                  a.click();
                  document.body.removeChild(a);
                  
                  URL.revokeObjectURL(downloadUrl);
                  setPassword('');
                }
                setIsProcessing(false);
              });
            }
          });
        }
      });
    } catch (err: any) {
      console.error(err);
      setError('PDF 처리 중 오류가 발생했습니다: ' + (err.message || err));
      setIsProcessing(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-8" id="pdf-unlocker-root">
      <div className="lg:col-span-2 space-y-6">
        {!file ? (
          <div
            onDragOver={(e) => e.preventDefault()}
            onDrop={handleDrop}
            onClick={() => fileInputRef.current?.click()}
            className="border-2 border-dashed border-zinc-200 hover:border-naver rounded-2xl p-12 text-center cursor-pointer bg-white hover:bg-zinc-50/50 transition-colors duration-200 flex flex-col items-center justify-center group"
          >
            <input
              type="file"
              ref={fileInputRef}
              onChange={handleFileChange}
              accept="application/pdf"
              className="hidden"
            />
            <div className="p-4 rounded-2xl bg-naver-light text-naver mb-4 group-hover:scale-110 transition-transform duration-200">
              <Unlock className="w-8 h-8" />
            </div>
            <h3 className="text-lg font-medium text-zinc-900 mb-1">잠금을 해제할 PDF 업로드</h3>
            <p className="text-sm text-zinc-500 mb-3">드롭하거나 클릭하여 파일 선택</p>
            <div className="text-xs text-zinc-400 bg-zinc-50 px-3 py-1.5 rounded-lg border border-zinc-100">
              암호화된 PDF 파일 지원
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
                </div>
              </div>
            </div>
            <button
              onClick={() => { setFile(null); setPassword(''); setError(null); }}
              className="text-xs text-zinc-400 hover:text-rose-600 transition-colors shrink-0 bg-zinc-50 hover:bg-rose-50 px-3 py-2 rounded-lg border border-zinc-100"
            >
              파일 교체
            </button>
          </div>
        )}

        {error && (
          <div className="p-4 bg-rose-50 text-rose-600 rounded-xl flex items-start gap-3 border border-rose-100 text-sm">
            <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
            <div>{error}</div>
          </div>
        )}
      </div>

      <div className="space-y-6">
        <div className="bg-white border border-zinc-100 rounded-2xl p-6 shadow-sm space-y-6">
          <h3 className="font-semibold text-zinc-900 border-b border-zinc-100 pb-4 flex items-center gap-2">
            <KeyRound className="w-4 h-4 text-zinc-500" />
            잠금 해제 설정
          </h3>

          {file ? (
            <div className="space-y-4">
              <div className="space-y-2">
                <label className="text-[11px] font-bold text-zinc-400 block uppercase">비밀번호 (선택/필수)</label>
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="비밀번호가 있다면 입력하세요"
                  className="w-full bg-white border border-zinc-200 rounded-lg px-3 py-2.5 text-sm text-zinc-800 focus:outline-naver"
                  onKeyDown={(e) => e.key === 'Enter' && handleUnlock()}
                />
                <p className="text-xs text-zinc-500 mt-1">사용자 잠금(열기)이 있다면 비밀번호를 입력해야 합니다. 소유자 제한만 있다면 비워두셔도 해제될 수 있습니다.</p>
              </div>

              <button
                onClick={handleUnlock}
                disabled={isProcessing}
                className={`w-full py-3.5 px-4 rounded-xl font-medium text-white flex items-center justify-center gap-2 shadow-sm transition-all duration-200 ${
                  isProcessing
                    ? 'bg-naver-light text-white cursor-wait'
                    : 'bg-naver hover:bg-naver-dark hover:shadow-naver/10 active:scale-[0.98]'
                }`}
              >
                {isProcessing ? (
                  <>
                    <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                    처리 중...
                  </>
                ) : (
                  <>
                    <Unlock className="w-5 h-5" />
                    잠금 해제 및 다운로드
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
