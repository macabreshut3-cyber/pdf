import React, { useState, useEffect } from 'react';
import { Cloud, FileText, Trash2, Edit2, Upload, AlertCircle, RefreshCw, File } from 'lucide-react';
import { ensureFolderExists, listFilesInFolder, deleteFileFromDrive, renameFileInDrive, saveFileToDrive } from '../utils/googleDrive';
import { getAccessToken } from '../utils/firebaseAuth';

interface DriveManagerProps {
  onOpenFile: (type: 'pdf' | 'hwp', fileId: string, fileName: string) => void;
}

export default function DriveManager({ onOpenFile }: DriveManagerProps) {
  const [folderId, setFolderId] = useState<string | null>(null);
  const [files, setFiles] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [editingFileId, setEditingFileId] = useState<string | null>(null);
  const [newFileName, setNewFileName] = useState('');

  const initializeDrive = async () => {
    setIsLoading(true);
    setError(null);
    try {
      const id = await ensureFolderExists('myPDFHWP');
      setFolderId(id);
      await fetchFiles(id);
    } catch (err: any) {
      setError('Google Drive 초기화 실패: ' + err.message);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    getAccessToken().then(token => {
      if (token) {
        initializeDrive();
      } else {
        setError('Google Drive 로그인이 필요합니다.');
      }
    });
  }, []);

  const fetchFiles = async (id: string) => {
    setIsLoading(true);
    try {
      const driveFiles = await listFilesInFolder(id);
      setFiles(driveFiles);
    } catch (err: any) {
      setError('파일 목록을 불러오는 중 오류 발생: ' + err.message);
    } finally {
      setIsLoading(false);
    }
  };

  const handleRefresh = () => {
    if (folderId) fetchFiles(folderId);
  };

  const handleDelete = async (fileId: string) => {
    if (!confirm('정말로 이 파일을 삭제하시겠습니까?')) return;
    try {
      setIsLoading(true);
      await deleteFileFromDrive(fileId);
      setFiles(files.filter(f => f.id !== fileId));
    } catch (err: any) {
      setError('삭제 실패: ' + err.message);
    } finally {
      setIsLoading(false);
    }
  };

  const startRename = (file: any) => {
    setEditingFileId(file.id);
    setNewFileName(file.name);
  };

  const handleRename = async (fileId: string) => {
    if (!newFileName.trim()) return;
    try {
      setIsLoading(true);
      await renameFileInDrive(fileId, newFileName);
      setFiles(files.map(f => f.id === fileId ? { ...f, name: newFileName } : f));
      setEditingFileId(null);
    } catch (err: any) {
      setError('이름 변경 실패: ' + err.message);
    } finally {
      setIsLoading(false);
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !folderId) return;

    try {
      setIsLoading(true);
      await saveFileToDrive(file, file.name, file.type || 'application/octet-stream', folderId);
      await fetchFiles(folderId);
    } catch (err: any) {
      setError('업로드 실패: ' + err.message);
    } finally {
      setIsLoading(false);
    }
  };

  const handleFileClick = (file: any) => {
    const name = file.name.toLowerCase();
    if (name.endsWith('.pdf')) {
      onOpenFile('pdf', file.id, file.name);
    } else if (name.endsWith('.hwp') || name.endsWith('.hwpx')) {
      onOpenFile('hwp', file.id, file.name);
    } else {
      alert('지원하지 않는 파일 형식입니다. PDF 또는 HWP/HWPX 파일만 열 수 있습니다.');
    }
  };

  return (
    <div className="flex flex-col h-[calc(100vh-16rem)] min-h-[600px] border border-zinc-200 rounded-2xl overflow-hidden bg-white shadow-sm relative">
      <div className="h-16 border-b border-zinc-200 bg-zinc-50/80 px-4 flex items-center justify-between shrink-0">
        <div className="flex items-center gap-3">
          <div className="p-2 bg-naver-light text-naver-dark rounded-lg shrink-0">
            <Cloud className="w-5 h-5" />
          </div>
          <div>
            <h4 className="text-sm font-semibold text-zinc-800">내 드라이브 관리 (myPDFHWP)</h4>
          </div>
        </div>
        
        <div className="flex items-center gap-2">
          <button
            onClick={handleRefresh}
            className="p-1.5 text-zinc-500 hover:bg-zinc-200 rounded-lg transition-colors"
            title="새로고침"
          >
            <RefreshCw className={`w-5 h-5 ${isLoading ? 'animate-spin' : ''}`} />
          </button>
          
          <label className="flex items-center gap-2 px-3 py-1.5 text-sm font-medium text-white bg-naver hover:bg-naver-dark rounded-lg transition-colors cursor-pointer">
            <Upload className="w-4 h-4" />
            <span className="hidden sm:inline">파일 업로드</span>
            <input 
              type="file" 
              className="hidden" 
              onChange={handleFileUpload} 
              accept=".pdf,.hwp,.hwpx"
            />
          </label>
        </div>
      </div>

      {error && (
        <div className="m-4 p-4 bg-rose-50 text-rose-600 rounded-xl flex items-center gap-3 border border-rose-100 text-sm">
          <AlertCircle className="w-5 h-5 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <div className="flex-1 overflow-auto p-4">
        {files.length === 0 && !isLoading && !error ? (
          <div className="h-full flex flex-col items-center justify-center text-zinc-400 gap-3">
            <Cloud className="w-12 h-12" />
            <p>myPDFHWP 폴더가 비어있습니다.</p>
          </div>
        ) : (
          <div className="grid gap-2">
            {files.map(file => (
              <div 
                key={file.id} 
                className="flex items-center justify-between p-3 border border-zinc-200 rounded-xl hover:bg-zinc-50 transition-colors"
              >
                <div 
                  className="flex items-center gap-3 flex-1 cursor-pointer min-w-0" 
                  onClick={() => handleFileClick(file)}
                >
                  {file.name.toLowerCase().endsWith('.pdf') ? (
                    <File className="w-6 h-6 text-red-500 shrink-0" />
                  ) : (
                    <FileText className="w-6 h-6 text-naver shrink-0" />
                  )}
                  
                  {editingFileId === file.id ? (
                    <input
                      type="text"
                      value={newFileName}
                      onChange={(e) => setNewFileName(e.target.value)}
                      onClick={(e) => e.stopPropagation()}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') handleRename(file.id);
                        if (e.key === 'Escape') setEditingFileId(null);
                      }}
                      onBlur={() => handleRename(file.id)}
                      className="flex-1 min-w-0 border border-naver-light rounded px-2 py-1 text-sm focus:outline-none focus:ring-2 focus:ring-naver"
                      autoFocus
                    />
                  ) : (
                    <span className="font-medium text-sm text-zinc-800 truncate">{file.name}</span>
                  )}
                </div>
                
                <div className="flex items-center gap-1 ml-4 shrink-0">
                  <button 
                    onClick={(e) => { e.stopPropagation(); startRename(file); }}
                    className="p-2 text-zinc-400 hover:text-naver hover:bg-naver-light rounded-lg transition-colors"
                    title="이름 변경"
                  >
                    <Edit2 className="w-4 h-4" />
                  </button>
                  <button 
                    onClick={(e) => { e.stopPropagation(); handleDelete(file.id); }}
                    className="p-2 text-zinc-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors"
                    title="삭제"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
