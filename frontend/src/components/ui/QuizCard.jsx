import React, { useState } from 'react';
import { clsx } from 'clsx';
import { CheckCircle2, XCircle, HelpCircle } from 'lucide-react';

export function QuizCard({ data }) {
  const [selected, setSelected] = useState(null);
  if (!data?.question || !data?.options?.length) return null;

  const answered = selected !== null;
  const selectedOpt = data.options.find(o => o.id === selected);
  const isCorrect = selectedOpt?.correct;

  return (
    <div className="mt-3 bg-gray-800 border border-gray-700 rounded-xl p-4">
      {/* Question */}
      <div className="flex items-start gap-2 mb-4">
        <HelpCircle size={15} className="text-indigo-400 flex-shrink-0 mt-0.5" />
        <p className="text-sm font-semibold text-white leading-relaxed">{data.question}</p>
      </div>

      {/* Options */}
      <div className="space-y-2">
        {data.options.map(opt => {
          const isSelected = selected === opt.id;
          const showCorrect = answered && opt.correct;
          const showWrong = answered && isSelected && !opt.correct;

          return (
            <button
              key={opt.id}
              onClick={() => !answered && setSelected(opt.id)}
              disabled={answered}
              className={clsx(
                'w-full text-left px-3 py-2.5 rounded-lg text-sm transition-all',
                !answered && 'bg-gray-700/60 hover:bg-gray-700 text-gray-200 border border-gray-600 hover:border-indigo-500/50',
                showCorrect && 'bg-green-900/30 border border-green-500/60 text-green-300',
                showWrong && 'bg-red-900/30 border border-red-500/60 text-red-300',
                answered && !showCorrect && !showWrong && 'bg-gray-800 text-gray-600 border border-gray-700 cursor-not-allowed',
              )}
            >
              <div className="flex items-center gap-2">
                <span className="font-mono text-xs text-gray-500 w-4 flex-shrink-0">
                  {opt.id.toUpperCase()}.
                </span>
                <span className="flex-1">{opt.text}</span>
                {showCorrect && <CheckCircle2 size={14} className="text-green-400 flex-shrink-0" />}
                {showWrong && <XCircle size={14} className="text-red-400 flex-shrink-0" />}
              </div>
            </button>
          );
        })}
      </div>

      {/* Result + Explanation */}
      {answered && (
        <div className={clsx(
          'mt-3 px-3 py-2.5 rounded-lg text-xs border',
          isCorrect
            ? 'bg-green-900/20 border-green-700/40 text-green-300'
            : 'bg-red-900/20 border-red-700/40 text-red-300'
        )}>
          <p className="font-semibold mb-1">{isCorrect ? '✅ Correct!' : '❌ Not quite.'}</p>
          {data.explanation && <p className="text-gray-400">{data.explanation}</p>}
        </div>
      )}
    </div>
  );
}
