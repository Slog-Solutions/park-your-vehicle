import DOMPurify from 'dompurify';
import React, { useRef, useEffect } from 'react';
import {
  Bold,
  Italic,
  Underline,
  Heading,
  Type,
  List,
  ListOrdered,
  Link2,
  Undo2,
  Redo2
} from 'lucide-react';

interface RichTextEditorProps {
  value: string;
  onChange: (val: string) => void;
}

export default function RichTextEditor({ value, onChange }: RichTextEditorProps) {
  const editorRef = useRef<HTMLDivElement>(null);
  const isUpdatingRef = useRef(false);

  // Sync value prop to editor's innerHTML
  useEffect(() => {
    if (editorRef.current && editorRef.current.innerHTML !== value && !isUpdatingRef.current) {
      editorRef.current.innerHTML = value || '<p><br></p>';
    }
  }, [value]);

  const handleInput = () => {
    if (editorRef.current) {
      isUpdatingRef.current = true;
      const html = editorRef.current.innerHTML;
      const clean = DOMPurify.sanitize(html === '<p><br></p>' || html === '<br>' ? '' : html);
      onChange(clean);
      isUpdatingRef.current = false;
    }
  };

  const execCommand = (command: string, arg: string = '') => {
    document.execCommand(command, false, arg);
    handleInput();
  };

  const addLink = () => {
    const url = prompt('Enter the link URL (e.g., https://example.com):');
    if (url) {
      execCommand('createLink', url);
    }
  };

  return (
    <div className="border border-gray-300 rounded-xl overflow-hidden bg-white shadow-sm focus-within:border-indigo-500 focus-within:ring-1 focus-within:ring-indigo-500 transition-all duration-200">
      {/* WYSIWYG Toolbar */}
      <div className="flex flex-wrap items-center gap-1 p-2 bg-gray-50 border-b border-gray-200 select-none">
        <button
          type="button"
          onClick={() => execCommand('undo')}
          className="p-1.5 hover:bg-white hover:shadow-sm rounded-lg text-gray-600 hover:text-indigo-600 transition"
          title="Undo"
        >
          <Undo2 size={16} />
        </button>
        <button
          type="button"
          onClick={() => execCommand('redo')}
          className="p-1.5 hover:bg-white hover:shadow-sm rounded-lg text-gray-600 hover:text-indigo-600 transition"
          title="Redo"
        >
          <Redo2 size={16} />
        </button>

        <div className="h-4 w-[1px] bg-gray-300 mx-1" />

        <button
          type="button"
          onClick={() => execCommand('formatBlock', '<h2>')}
          className="p-1.5 hover:bg-white hover:shadow-sm rounded-lg text-gray-600 hover:text-indigo-600 transition font-bold"
          title="Heading H2"
        >
          <Heading size={16} />
        </button>
        <button
          type="button"
          onClick={() => execCommand('formatBlock', '<p>')}
          className="p-1.5 hover:bg-white hover:shadow-sm rounded-lg text-gray-600 hover:text-indigo-600 transition"
          title="Paragraph"
        >
          <Type size={16} />
        </button>

        <div className="h-4 w-[1px] bg-gray-300 mx-1" />

        <button
          type="button"
          onClick={() => execCommand('bold')}
          className="p-1.5 hover:bg-white hover:shadow-sm rounded-lg text-gray-600 hover:text-indigo-600 transition"
          title="Bold"
        >
          <Bold size={16} />
        </button>
        <button
          type="button"
          onClick={() => execCommand('italic')}
          className="p-1.5 hover:bg-white hover:shadow-sm rounded-lg text-gray-600 hover:text-indigo-600 transition"
          title="Italic"
        >
          <Italic size={16} />
        </button>
        <button
          type="button"
          onClick={() => execCommand('underline')}
          className="p-1.5 hover:bg-white hover:shadow-sm rounded-lg text-gray-600 hover:text-indigo-600 transition"
          title="Underline"
        >
          <Underline size={16} />
        </button>

        <div className="h-4 w-[1px] bg-gray-300 mx-1" />

        <button
          type="button"
          onClick={() => execCommand('insertUnorderedList')}
          className="p-1.5 hover:bg-white hover:shadow-sm rounded-lg text-gray-600 hover:text-indigo-600 transition"
          title="Bullet List"
        >
          <List size={16} />
        </button>
        <button
          type="button"
          onClick={() => execCommand('insertOrderedList')}
          className="p-1.5 hover:bg-white hover:shadow-sm rounded-lg text-gray-600 hover:text-indigo-600 transition"
          title="Numbered List"
        >
          <ListOrdered size={16} />
        </button>

        <div className="h-4 w-[1px] bg-gray-300 mx-1" />

        <button
          type="button"
          onClick={addLink}
          className="p-1.5 hover:bg-white hover:shadow-sm rounded-lg text-gray-600 hover:text-indigo-600 transition"
          title="Insert Link"
        >
          <Link2 size={16} />
        </button>
      </div>

      {/* Editor editable container */}
      <div
        ref={editorRef}
        contentEditable
        onInput={handleInput}
        onBlur={handleInput}
        className="p-4 min-h-[360px] max-h-[600px] overflow-y-auto focus:outline-none prose prose-sm max-w-none text-slate-800 bg-white leading-relaxed text-sm"
        style={{ minHeight: '360px' }}
      />
    </div>
  );
}
