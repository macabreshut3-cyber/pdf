import React, { useState, useRef, useEffect } from 'react';
import { Upload, FileText, Download, AlertCircle, Save, X, Cloud } from 'lucide-react';
import { createEditor, RhwpEditor } from '@rhwp/editor';
import { createPicker, downloadFileFromDrive, saveFileToDrive, ensureFolderExists } from '../utils/googleDrive';
import { getAccessToken } from '../utils/firebaseAuth';

interface HwpEditorProps {
  fileToLoad?: { id: string, name: string } | null;
}

export default function HwpEditor({ fileToLoad }: HwpEditorProps) {
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [pageCount, setPageCount] = useState<number | null>(null);
  const editorRef = useRef<RhwpEditor | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    return () => {
      if (editorRef.current) {
        editorRef.current.destroy();
        editorRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    if (fileToLoad) {
      handleLoadFromDriveId(fileToLoad.id, fileToLoad.name);
    }
  }, [fileToLoad]);

  const handleLoadFromDriveId = async (fileId: string, name: string) => {
    setIsLoading(true);
    try {
      const buffer = await downloadFileFromDrive(fileId);
      const blob = new Blob([buffer]);
      const driveFile = new File([blob], name, { type: blob.type });
      handleFile(driveFile, true);
    } catch (err: any) {
      setError('드라이브에서 파일 로드 실패: ' + err.message);
    } finally {
      setIsLoading(false);
    }
  };

  // file이 세팅되고 containerRef가 마운트되면 에디터를 생성합니다.
  useEffect(() => {
    let isCancelled = false;

    async function loadEditor() {
      if (!file || !containerRef.current) return;
      
      setIsLoading(true);
      setError(null);
      setPageCount(null);

      try {
        if (editorRef.current) {
          editorRef.current.destroy();
          editorRef.current = null;
        }

        containerRef.current.innerHTML = '';
        const editor = await createEditor(containerRef.current, {
          width: '100%',
          height: '100%',
        });
        
        if (isCancelled) {
          editor.destroy();
          return;
        }
        
        editorRef.current = editor;

        const arrayBuffer = await file.arrayBuffer();
        const result = await editor.loadFile(arrayBuffer, file.name);
        
        if (!isCancelled) {
          setPageCount(result.pageCount);
        }
      } catch (err: any) {
        if (!isCancelled) {
          console.error(err);
          setError('파일을 로드하는 중 오류가 발생했습니다: ' + (err.message || err));
        }
      } finally {
        if (!isCancelled) {
          setIsLoading(false);
        }
      }
    }

    loadEditor();

    return () => {
      isCancelled = true;
    };
  }, [file]);

  const handleFile = async (selectedFile: File, isFromDrive = false) => {
    if (!selectedFile.name.toLowerCase().match(/\.hwpx?$/)) {
      setError('HWP 또는 HWPX 파일만 업로드할 수 있습니다.');
      return;
    }
    setError(null);
    setFile(selectedFile);

    if (!isFromDrive) {
      try {
        const token = await getAccessToken();
        if (token) {
          const folderId = await ensureFolderExists('myPDFHWP');
          await saveFileToDrive(selectedFile, selectedFile.name, selectedFile.type || 'application/octet-stream', folderId);
          console.log('Automatically saved to Drive:', selectedFile.name);
        }
      } catch (err) {
        console.error('Failed to auto-save to Drive:', err);
      }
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

  const handleExportHwp = async () => {
    if (!editorRef.current || !file) return;
    setIsLoading(true);
    try {
      const bytes = await editorRef.current.exportHwp();
      const blob = new Blob([bytes], { type: 'application/x-hwp' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = file.name.replace(/\.hwpx?$/i, '') + '_edited.hwp';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch (err: any) {
      console.error(err);
      setError('HWP 저장 중 오류 발생: ' + (err.message || err));
    } finally {
      setIsLoading(false);
    }
  };

  const handleExportHwpx = async () => {
    if (!editorRef.current || !file) return;
    setIsLoading(true);
    try {
      const bytes = await editorRef.current.exportHwpx();
      const blob = new Blob([bytes], { type: 'application/hwp+zip' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = file.name.replace(/\.hwpx?$/i, '') + '_edited.hwpx';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch (err: any) {
      console.error(err);
      setError('HWPX 저장 중 오류 발생: ' + (err.message || err));
    } finally {
      setIsLoading(false);
    }
  };

  const handleClose = () => {
    setFile(null);
    setPageCount(null);
    if (editorRef.current) {
      editorRef.current.destroy();
      editorRef.current = null;
    }
  };

  const handleLoadFromDrive = async (e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      await createPicker(async (fileId, name) => {
        setIsLoading(true);
        try {
          const buffer = await downloadFileFromDrive(fileId);
          const blob = new Blob([buffer]);
          const driveFile = new File([blob], name, { type: blob.type });
          handleFile(driveFile);
        } catch (err: any) {
          setError('드라이브에서 파일 로드 실패: ' + err.message);
        } finally {
          setIsLoading(false);
        }
      });
    } catch (err: any) {
      setError('드라이브 피커 로드 실패: ' + err.message);
    }
  };

  const handleSaveToDrive = async (format: 'hwp' | 'hwpx') => {
    if (!editorRef.current || !file) return;
    setIsLoading(true);
    try {
      const bytes = format === 'hwp' ? await editorRef.current.exportHwp() : await editorRef.current.exportHwpx();
      const mimeType = format === 'hwp' ? 'application/x-hwp' : 'application/hwp+zip';
      const ext = format === 'hwp' ? '.hwp' : '.hwpx';
      
      const blob = new Blob([bytes], { type: mimeType });
      const newName = file.name.replace(/\.hwpx?$/i, '') + '_edited' + ext;
      
      const folderId = await ensureFolderExists('myPDFHWP');
      await saveFileToDrive(blob, newName, mimeType, folderId);
      alert('구글 드라이브에 성공적으로 저장되었습니다!');
    } catch (err: any) {
      console.error(err);
      setError('구글 드라이브 저장 중 오류 발생: ' + (err.message || err));
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="flex flex-col h-[calc(100vh-16rem)] min-h-[600px] border border-zinc-200 rounded-2xl overflow-hidden bg-white shadow-sm relative">
      {!file ? (
        <div
          onDragOver={(e) => e.preventDefault()}
          onDrop={handleDrop}
          onClick={() => fileInputRef.current?.click()}
          className="flex-1 flex flex-col items-center justify-center p-12 text-center cursor-pointer hover:bg-zinc-50 transition-colors duration-200"
        >
          <input
            type="file"
            ref={fileInputRef}
            onChange={handleFileChange}
            accept=".hwp,.hwpx"
            className="hidden"
          />
          <div className="p-4 rounded-2xl bg-naver-light text-naver mb-4 hover:scale-110 transition-transform duration-200">
            <FileText className="w-10 h-10" />
          </div>
          <h3 className="text-xl font-medium text-zinc-900 mb-2">HWP / HWPX 파일 열기</h3>
          <div className="flex gap-4">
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
          {error && (
            <div className="mt-6 p-4 bg-rose-50 text-rose-600 rounded-xl flex items-center gap-3 border border-rose-100 text-sm">
              <AlertCircle className="w-5 h-5 shrink-0" />
              <span>{error}</span>
            </div>
          )}
        </div>
      ) : (
        <div className="flex flex-col h-full">
          <div className="h-16 border-b border-zinc-200 bg-zinc-50/80 px-4 flex items-center justify-between shrink-0">
            <div className="flex items-center gap-3 min-w-0">
              <div className="p-2 bg-naver-light text-naver-dark rounded-lg shrink-0">
                <FileText className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <h4 className="text-sm font-semibold text-zinc-800 truncate" title={file.name}>
                  {file.name}
                </h4>
                {pageCount !== null && (
                  <div className="text-xs text-zinc-500">
                    총 {pageCount} 페이지
                  </div>
                )}
              </div>
            </div>
            
            <div className="flex items-center gap-2">
              <button
                onClick={handleExportHwp}
                disabled={isLoading}
                className="flex items-center gap-2 px-3 py-1.5 text-sm font-medium text-white bg-naver hover:bg-naver-dark rounded-lg transition-colors disabled:opacity-50"
              >
                <Save className="w-4 h-4" />
                <span className="hidden sm:inline">PC에 저장 (HWP)</span>
              </button>
              <button
                onClick={() => handleSaveToDrive('hwp')}
                disabled={isLoading}
                className="flex items-center gap-2 px-3 py-1.5 text-sm font-medium text-zinc-700 bg-white border border-zinc-200 hover:bg-zinc-50 rounded-lg transition-colors disabled:opacity-50"
              >
                <Cloud className="w-4 h-4 text-naver" />
                <span className="hidden sm:inline">Drive에 저장</span>
              </button>
              <div className="w-px h-6 bg-zinc-200 mx-1"></div>
              <button
                onClick={handleClose}
                className="p-1.5 text-zinc-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors"
                title="닫기"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>
          
          {error && (
            <div className="m-4 p-4 bg-rose-50 text-rose-600 rounded-xl flex items-center gap-3 border border-rose-100 text-sm">
              <AlertCircle className="w-5 h-5 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <div className="flex-1 relative bg-zinc-100 overflow-hidden">
            <div ref={containerRef} className="absolute inset-0" />
            
            {isLoading && !error && (
              <div className="absolute inset-0 bg-white/50 backdrop-blur-sm flex items-center justify-center z-10">
                <div className="flex flex-col items-center gap-3">
                  <div className="w-8 h-8 border-4 border-naver-light border-t-naver rounded-full animate-spin" />
                  <span className="text-sm font-medium text-zinc-600">처리 중...</span>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

