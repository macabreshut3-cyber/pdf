import React, { useState, useEffect } from 'react';
import { motion } from 'motion/react';
import { ImageIcon, FileStack, Scissors, FileText, Settings, Heart, HelpCircle, Unlock, LogOut, Cloud, File } from 'lucide-react';
import ImageToPdfConverter from './components/ImageToPdfConverter';
import PdfMerger from './components/PdfMerger';
import PdfSplitter from './components/PdfSplitter';
import PdfUnlocker from './components/PdfUnlocker';
import HwpEditor from './components/HwpEditor';
import PdfViewer from './components/PdfViewer';
import DriveManager from './components/DriveManager';
import { initAuth, googleSignIn, logout } from './utils/firebaseAuth';
import type { User } from 'firebase/auth';

type TabType = 'image-to-pdf' | 'pdf-merge' | 'pdf-split' | 'pdf-unlock' | 'hwp-editor' | 'drive-manager' | 'pdf-viewer';

export default function App() {
  const [activeTab, setActiveTab] = useState<TabType>('image-to-pdf');
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [isLoggingIn, setIsLoggingIn] = useState(false);
  const [fileToOpen, setFileToOpen] = useState<{ id: string, name: string } | null>(null);

  useEffect(() => {
    const unsubscribe = initAuth(
      (u, t) => {
        setUser(u);
        setToken(t);
      },
      () => {
        setUser(null);
        setToken(null);
      }
    );
    return () => unsubscribe();
  }, []);

  const handleLogin = async () => {
    setIsLoggingIn(true);
    try {
      const result = await googleSignIn();
      if (result) {
        setToken(result.accessToken);
        setUser(result.user);
      }
    } catch (err) {
      console.error('Login failed:', err);
    } finally {
      setIsLoggingIn(false);
    }
  };

  const handleLogout = async () => {
    await logout();
    if (activeTab === 'drive-manager' || activeTab === 'pdf-viewer') {
      setActiveTab('image-to-pdf');
    }
  };

  const handleOpenFile = (type: 'pdf' | 'hwp', fileId: string, fileName: string) => {
    setFileToOpen({ id: fileId, name: fileName });
    setActiveTab(type === 'pdf' ? 'pdf-viewer' : 'hwp-editor');
  };

  return (
    <div className="min-h-screen bg-zinc-50 flex flex-col selection:bg-naver-light selection:text-green-900" id="app-viewport">
      {/* 글로벌 헤더 */}
      <header className="bg-white border-b border-zinc-200/80 sticky top-0 z-50 shadow-3xs" id="app-header">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          <div className="flex items-center gap-4">
            <a href="/" className="flex items-center" title="Naver PDF">
              <h1 className="font-sans font-extrabold text-naver tracking-tight text-2xl flex items-center">
                NAVER <span className="text-zinc-800 ml-1.5 font-bold">PDF</span>
              </h1>
            </a>
            <span className="text-[10px] bg-naver-light text-naver-dark px-1.5 py-0.5 rounded-sm font-bold border border-naver-light/50 hidden sm:inline-block">BETA</span>
          </div>

          <div className="flex items-center gap-4">
            <a
              href="#instructions"
              onClick={(e) => {
                e.preventDefault();
                alert('이 도구는 기기 내에서 로컬로 작동합니다. 여러분의 소중한 이미지나 PDF 파일은 외부 서버로 절대 업로드되지 않으므로, 완전히 안전하게 오프라인에서도 사용하실 수 있습니다.');
              }}
              className="p-2 text-zinc-400 hover:text-zinc-600 rounded-lg hover:bg-zinc-100 transition-colors flex items-center gap-1 text-xs font-medium"
              title="보안 안내"
            >
              <HelpCircle className="w-4 h-4" />
              <span className="hidden sm:inline">로컬 보안 안심 처리</span>
            </a>
            
            {user ? (
              <div className="flex items-center gap-3 border-l border-zinc-200 pl-4">
                <img src={user.photoURL || ''} alt="Profile" className="w-8 h-8 rounded-full border border-zinc-200" />
                <button
                  onClick={handleLogout}
                  className="p-2 text-zinc-400 hover:text-rose-600 rounded-lg hover:bg-rose-50 transition-colors flex items-center gap-1 text-xs font-medium"
                  title="로그아웃"
                >
                  <LogOut className="w-4 h-4" />
                  <span className="hidden sm:inline">로그아웃</span>
                </button>
              </div>
            ) : (
              <div className="border-l border-zinc-200 pl-4">
                <button 
                  onClick={handleLogin}
                  disabled={isLoggingIn}
                  className="gsi-material-button bg-white border border-zinc-300 rounded hover:bg-zinc-50 h-10 px-3 flex items-center gap-2 shadow-sm transition-colors"
                >
                  <div className="gsi-material-button-icon">
                    <svg version="1.1" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" xmlnsXlink="http://www.w3.org/1999/xlink" style={{display: 'block', width: '20px', height: '20px'}}>
                      <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"></path>
                      <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"></path>
                      <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"></path>
                      <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"></path>
                      <path fill="none" d="M0 0h48v48H0z"></path>
                    </svg>
                  </div>
                  <span className="text-sm font-medium text-zinc-700">구글 드라이브 연결</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8" id="app-main">
        <div className="flex flex-col lg:flex-row gap-8">
          {/* 사이드바 */}
          <div className="w-full lg:w-72 shrink-0 space-y-6">
            <div className="bg-white p-6 rounded-2xl border border-zinc-200 shadow-2xs space-y-4">
              <h2 className="font-display font-bold text-xl text-zinc-900 tracking-tight leading-tight">
                서버 전송 없이 안전하게 브라우저에서 <br/><span className="text-naver">즉시 편집</span>하세요
              </h2>
              <p className="text-zinc-500 text-sm leading-relaxed">
                다양한 PDF 유틸리티(병합, 분할, 변환, 잠금 해제)와 더불어 HWP/HWPX 문서의 뷰어 및 에디터 기능을 제공합니다.
              </p>
            </div>

            <div className="flex flex-col bg-white p-1.5 rounded-2xl border border-zinc-200 shadow-2xs gap-1" id="tabs-navigation">
              <button
                type="button"
                onClick={() => setActiveTab('image-to-pdf')}
                className={`w-full py-3 px-4 rounded-xl text-sm font-semibold transition-all flex items-center justify-start gap-3 ${
                  activeTab === 'image-to-pdf'
                    ? 'bg-naver text-white shadow-sm shadow-naver/10'
                    : 'text-zinc-600 hover:text-zinc-900 hover:bg-zinc-50'
                }`}
              >
                <ImageIcon className="w-5 h-5 shrink-0" />
                이미지를 PDF로
              </button>
              
              <button
                type="button"
                onClick={() => setActiveTab('pdf-merge')}
                className={`w-full py-3 px-4 rounded-xl text-sm font-semibold transition-all flex items-center justify-start gap-3 ${
                  activeTab === 'pdf-merge'
                    ? 'bg-naver text-white shadow-sm shadow-naver/10'
                    : 'text-zinc-600 hover:text-zinc-900 hover:bg-zinc-50'
                }`}
              >
                <FileStack className="w-5 h-5 shrink-0" />
                PDF 파일 병합
              </button>
              
              <button
                type="button"
                onClick={() => setActiveTab('pdf-split')}
                className={`w-full py-3 px-4 rounded-xl text-sm font-semibold transition-all flex items-center justify-start gap-3 ${
                  activeTab === 'pdf-split'
                    ? 'bg-naver text-white shadow-sm shadow-naver/10'
                    : 'text-zinc-600 hover:text-zinc-900 hover:bg-zinc-50'
                }`}
              >
                <Scissors className="w-5 h-5 shrink-0" />
                PDF 파일 분할
              </button>
              
              <button
                type="button"
                onClick={() => setActiveTab('pdf-unlock')}
                className={`w-full py-3 px-4 rounded-xl text-sm font-semibold transition-all flex items-center justify-start gap-3 ${
                  activeTab === 'pdf-unlock'
                    ? 'bg-naver text-white shadow-sm shadow-naver/10'
                    : 'text-zinc-600 hover:text-zinc-900 hover:bg-zinc-50'
                }`}
              >
                <Unlock className="w-5 h-5 shrink-0" />
                PDF 잠금 해제
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('hwp-editor')}
                className={`w-full py-3 px-4 rounded-xl text-sm font-semibold transition-all flex items-center justify-start gap-3 ${
                  activeTab === 'hwp-editor'
                    ? 'bg-naver text-white shadow-sm shadow-naver/10'
                    : 'text-zinc-600 hover:text-zinc-900 hover:bg-zinc-50'
                }`}
              >
                <FileText className="w-5 h-5 shrink-0" />
                HWP 뷰어/편집
              </button>
              
              <button
                type="button"
                onClick={() => setActiveTab('drive-manager')}
                className={`w-full py-3 px-4 rounded-xl text-sm font-semibold transition-all flex items-center justify-start gap-3 ${
                  activeTab === 'drive-manager'
                    ? 'bg-naver text-white shadow-sm shadow-naver/10'
                    : 'text-zinc-600 hover:text-zinc-900 hover:bg-zinc-50'
                }`}
              >
                <Cloud className="w-5 h-5 shrink-0" />
                Google Drive 관리
              </button>
            </div>
          </div>

          {/* 탭 콘텐츠 렌더러 */}
          <div className="flex-1 min-w-0" id="tab-content-container">
            <motion.div
              key={activeTab}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -12 }}
              transition={{ duration: 0.2 }}
            >
              {activeTab === 'image-to-pdf' && <ImageToPdfConverter />}
              {activeTab === 'pdf-merge' && <PdfMerger />}
              {activeTab === 'pdf-split' && <PdfSplitter />}
              {activeTab === 'pdf-unlock' && <PdfUnlocker />}
              {activeTab === 'hwp-editor' && <HwpEditor fileToLoad={activeTab === 'hwp-editor' ? fileToOpen : null} />}
              {activeTab === 'drive-manager' && <DriveManager onOpenFile={handleOpenFile} />}
              {activeTab === 'pdf-viewer' && <PdfViewer fileId={fileToOpen?.id} fileName={fileToOpen?.name} />}
            </motion.div>
          </div>
        </div>
      </main>

      {/* 푸터 */}
      <footer className="bg-white border-t border-zinc-200 py-6 text-center text-xs text-zinc-400 mt-12" id="app-footer">
        <div className="max-w-7xl mx-auto px-4 flex flex-col sm:flex-row items-center justify-between gap-4">
          <p>© 2026 PDF 생성 및 관리 도구. All rights reserved.</p>
          <div className="flex items-center gap-1 text-[11px] text-zinc-400 font-medium">
            <span>로컬 웹 전용 엔진</span>
            <span>•</span>
            <span>보안 걱정 없는 100% 클라이언트 브라우저 연산</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
