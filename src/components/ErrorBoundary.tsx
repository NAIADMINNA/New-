import { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
  isPermissionError: boolean;
}

export class ErrorBoundary extends Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = { hasError: false, message: '', isPermissionError: false };
  }

  static getDerivedStateFromError(error: Error): State {
    let readable = 'เกิดข้อผิดพลาดในการเชื่อมต่อระบบข้อมูล กรุณาลองใหม่อีกครั้ง';
    let isPermissionError = false;
    const raw = error?.message || '';
    if (raw.includes('Quota exceeded')) {
      readable =
        'การใช้งานฐานข้อมูลเกินโควตารายวันของระบบ กรุณาลองใหม่ในวันถัดไปหรือติดต่อผู้ดูแลระบบ';
    } else if (raw.includes('Missing or insufficient permissions') || raw.includes('permission-denied')) {
      isPermissionError = true;
      readable =
        'ฐานข้อมูลยังไม่อนุญาตให้เข้าถึงข้อมูล กรุณาเปิดหน้า Firestore Rules ใน Firebase Console วางกฎสิทธิ์แล้วกด Publish จากนั้นกดโหลดหน้านี้ใหม่ครับ';
    }
    return { hasError: true, message: readable, isPermissionError };
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo): void {
    console.error('Application ErrorBoundary caught:', error, errorInfo);
  }

  handleReset = (): void => {
    this.setState({ hasError: false, message: '', isPermissionError: false });
    window.location.reload();
  };

  render(): ReactNode {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#F7F9FC] flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-white border border-slate-200 rounded-2xl p-8 text-center">
            <div className="mx-auto w-12 h-12 rounded-full bg-rose-50 text-rose-600 flex items-center justify-center mb-4">
              <AlertTriangle className="w-6 h-6" aria-hidden="true" />
            </div>
            <h1 className="text-lg font-semibold text-slate-900 mb-2">
              ไม่สามารถโหลดข้อมูลได้ชั่วคราว
            </h1>
            <p className="text-sm text-slate-600 leading-relaxed mb-6">
              {this.state.message}
            </p>
            <div className="flex flex-col sm:flex-row items-center justify-center gap-2.5">
              {this.state.isPermissionError && (
                <a
                  href="https://console.firebase.google.com/project/newyear2027-98df7/firestore/databases/-default-/rules"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-slate-200 bg-white text-slate-700 text-sm font-medium hover:bg-slate-50 transition-colors whitespace-nowrap"
                >
                  เปิดหน้า Firestore Rules
                </a>
              )}
              <button
                type="button"
                onClick={this.handleReset}
                className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-brand text-white text-sm font-medium hover:bg-brandstrong transition-colors cursor-pointer whitespace-nowrap"
              >
                <RotateCcw className="w-4 h-4" aria-hidden="true" />
                โหลดหน้านี้ใหม่
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
