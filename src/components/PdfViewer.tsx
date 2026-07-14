import React, { useState, useEffect, useRef } from 'react';
import { Download, AlertCircle, Cloud, FileText, Upload } from 'lucide-react';
import { downloadFileFromDrive, ensureFolderExists, saveFileToDrive } from '../utils/googleDrive';
import { getAccessToken } from '../utils/firebaseAuth';

interface PdfViewerProps {
  fileId?: string;
  fileName?: string;
}

export default function PdfViewer({ fileId, fileName }: PdfViewerProps) {
  const [blobUrl, setBlobUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [currentFileName, setCurrentFileName] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (fileId && fileName) {
      loadDriveFile(fileId, fileName);
    }
    
    return () => {
      if (blobUrl) {
        URL.revokeObjectURL(blobUrl);
      }
    };
  }, [fileId, fileName]);

  const loadDriveFile = async (id: string, name: string) => {
    setIsLoading(true);
    setError(null);
    try {
      const buffer = await downloadFileFromDrive(id);
      const blob = new Blob([buffer], { type: 'application/pdf' });
      const url = URL.createObjectURL(blob);
      setBlobUrl(url);
      setCurrentFileName(name);
    } catch (err: any) {
      console.error(err);
      setError('PDF 파일을 불러오는 중 오류가 발생했습니다.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleLocalFile = async (file: File) => {
    if (file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) {
      setError('PDF 파일만 열 수 있습니다.');
      return;
    }
    
    setIsLoading(true);
    setError(null);
    setCurrentFileName(file.name);
    
    try {
      const url = URL.createObjectURL(file);
      setBlobUrl(url);
      
      // Auto-save to Google Drive
      const token = await getAccessToken();
      if (token) {
        const folderId = await ensureFolderExists('myPDFHWP');
        await saveFileToDrive(file, file.name, 'application/pdf', folderId);
        console.log('Automatically saved to Drive:', file.name);
      }
    } catch (err: any) {
      setError('파일 처리 중 오류가 발생했습니다: ' + err.message);
    } finally {
      setIsLoading(false);
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      handleLocalFile(e.dataTransfer.files[0]);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      handleLocalFile(e.target.files[0]);
    }
  };

  return (
    <div className="flex flex-col h-[calc(100vh-16rem)] min-h-[600px] border border-zinc-200 rounded-2xl overflow-hidden bg-white shadow-sm relative">
      <div className="h-16 border-b border-zinc-200 bg-zinc-50/80 px-4 flex items-center justify-between shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <h4 className="text-sm font-semibold text-zinc-800 truncate" title={currentFileName || 'PDF 뷰어'}>
            {currentFileName || 'PDF 뷰어'}
          </h4>
        </div>
      </div>
      
      <div 
        className="flex-1 relative bg-zinc-100 overflow-hidden"
        onDragOver={(e) => { e.preventDefault(); }}
        onDrop={handleDrop}
      >
        {isLoading && (
          <div className="absolute inset-0 flex items-center justify-center bg-white/50 z-10 backdrop-blur-sm">
            <div className="flex flex-col items-center gap-3">
              <div className="w-8 h-8 border-4 border-naver-light border-t-naver rounded-full animate-spin" />
              <span className="text-sm font-medium text-zinc-600">파일을 불러오는 중...</span>
            </div>
          </div>
        )}
        
        {error && (
          <div className="absolute inset-0 flex items-center justify-center p-6">
            <div className="flex flex-col items-center gap-4 bg-white p-8 rounded-2xl border border-rose-100 shadow-sm text-center">
              <div className="p-3 bg-rose-100 text-rose-600 rounded-xl">
                <AlertCircle className="w-8 h-8" />
              </div>
              <div>
                <p className="text-rose-600 font-medium mb-1">불러오기 실패</p>
                <p className="text-sm text-zinc-500">{error}</p>
              </div>
            </div>
          </div>
        )}
        
        {!isLoading && !error && blobUrl && (
          <iframe 
            src={blobUrl} 
            className="w-full h-full border-none"
            title="PDF Viewer"
          />
        )}
        
        {!isLoading && !error && !blobUrl && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-4">
            <div className="p-4 rounded-2xl bg-naver-light text-naver">
              <FileText className="w-12 h-12" />
            </div>
            <div className="text-center">
              <h3 className="text-lg font-medium text-zinc-900">PDF 파일 열기</h3>
              <p className="text-sm text-zinc-500 mt-1">PDF 파일을 드래그하여 놓거나 클릭하여 선택하세요</p>
            </div>
            
            <button
              onClick={() => fileInputRef.current?.click()}
              className="px-6 py-2.5 bg-naver text-white font-medium rounded-xl hover:bg-naver-dark transition-colors"
            >
              내 PC에서 열기
            </button>
            <input 
              type="file"
              ref={fileInputRef}
              className="hidden"
              onChange={handleFileChange}
              accept=".pdf"
            />
          </div>
        )}
      </div>
    </div>
  );
}
