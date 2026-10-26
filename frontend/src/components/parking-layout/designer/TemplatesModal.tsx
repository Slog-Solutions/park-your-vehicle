import { useMemo } from 'react';
import { Layer, Stage } from 'react-konva';
import { Modal, btnSecondary } from '../../dashboard/operators/Modal';
import { TEMPLATES, type Template } from '../templates';
import { ElementNode } from '../Shapes';
import { levelBounds } from '../geometry';

function Thumb({ t }: { t: Template }) {
  const els = useMemo(() => t.build(), [t]);
  const b = levelBounds(els);
  const W = 220, H = 130;
  const s = Math.min((W - 16) / (b.x2 - b.x1 || 1), (H - 16) / (b.y2 - b.y1 || 1));
  return (
    <Stage width={W} height={H} scaleX={s} scaleY={s} x={8 - b.x1 * s} y={8 - b.y1 * s} listening={false}>
      <Layer>{els.map((el) => <ElementNode key={el.id} el={el} />)}</Layer>
    </Stage>
  );
}

export default function TemplatesModal({ open, onClose, onPick }: { open: boolean; onClose: () => void; onPick: (t: Template) => void }) {
  return (
    <Modal open={open} onClose={onClose} size="lg" title="Start from a template" subtitle="You can change everything afterwards."
      footer={<button className={btnSecondary} onClick={onClose}>Cancel</button>}>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {TEMPLATES.map((t) => (
          <button key={t.id} onClick={() => onPick(t)}
            className="text-left rounded-xl border-2 border-gray-200 dark:border-gray-700 hover:border-teal-500 overflow-hidden transition-colors">
            <div className="bg-slate-50 dark:bg-gray-800 flex justify-center"><Thumb t={t} /></div>
            <div className="p-3">
              <p className="font-bold text-gray-900 dark:text-white">{t.name}</p>
              <p className="text-xs text-gray-500 dark:text-gray-400">{t.description}</p>
            </div>
          </button>
        ))}
      </div>
    </Modal>
  );
}
