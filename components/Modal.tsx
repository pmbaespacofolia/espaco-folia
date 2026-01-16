
import React from 'react';
import { X, AlertTriangle, CheckCircle2, Info, HelpCircle } from 'lucide-react';

interface ModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm?: () => void;
  title: string;
  message: string;
  type?: 'confirm' | 'info' | 'error' | 'success';
  confirmText?: string;
  cancelText?: string;
}

const Modal: React.FC<ModalProps> = ({
  isOpen,
  onClose,
  onConfirm,
  title,
  message,
  type = 'info',
  confirmText = 'Confirmar',
  cancelText = 'Cancelar'
}) => {
  if (!isOpen) return null;

  const icons = {
    confirm: <HelpCircle className="text-blue-600" size={40} />,
    info: <Info className="text-blue-600" size={40} />,
    error: <AlertTriangle className="text-red-600" size={40} />,
    success: <CheckCircle2 className="text-green-600" size={40} />
  };

  const colors = {
    confirm: 'bg-blue-600 hover:bg-blue-700',
    info: 'bg-blue-600 hover:bg-blue-700',
    error: 'bg-red-600 hover:bg-red-700',
    success: 'bg-green-600 hover:bg-green-700'
  };

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-in fade-in duration-200">
      <div className="bg-white rounded-3xl shadow-2xl max-w-md w-full overflow-hidden animate-in zoom-in-95 duration-200">
        <div className="p-6 text-center">
          <div className="flex justify-center mb-4">
            {icons[type]}
          </div>
          <h3 className="text-xl font-bold text-slate-800 mb-2 uppercase tracking-tight">{title}</h3>
          <p className="text-slate-600 text-sm leading-relaxed mb-8">{message}</p>
          
          <div className="flex gap-3 justify-center">
            {onConfirm && (
              <button
                onClick={() => { onConfirm(); onClose(); }}
                className={`flex-1 py-3 px-6 rounded-xl text-white font-bold transition-all active:scale-95 ${colors[type]}`}
              >
                {confirmText}
              </button>
            )}
            <button
              onClick={onClose}
              className={`flex-1 py-3 px-6 rounded-xl font-bold transition-all active:scale-95 ${onConfirm ? 'bg-slate-100 text-slate-600 hover:bg-slate-200' : colors[type] + ' text-white'}`}
            >
              {onConfirm ? cancelText : 'Fechar'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Modal;
