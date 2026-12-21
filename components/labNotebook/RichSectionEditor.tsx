'use client';

import React, { useEffect, useRef, useState } from 'react';
import { EditorContent, useEditor } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import { Table, TableCell, TableHeader, TableRow } from '@tiptap/extension-table';
import Placeholder from '@tiptap/extension-placeholder';
import { Bold, Code, Heading3, Italic, Link2, List, ListOrdered } from 'lucide-react';
import { editorHtmlToMarkdown, markdownToEditorHtml } from './markdownHtmlBridge';
import styles from './labNotebook.module.css';

interface RichSectionEditorProps {
  value: string;
  placeholder: string;
  ariaLabel: string;
  readOnly?: boolean;
  onChange: (nextMarkdown: string) => void;
  onFocus?: () => void;
  onTextSelect?: (selectedText: string) => void;
}

export function RichSectionEditor({
  value,
  placeholder,
  ariaLabel,
  readOnly = false,
  onChange,
  onFocus,
  onTextSelect,
}: RichSectionEditorProps) {
  const [focused, setFocused] = useState(false);
  const lastEmittedMdRef = useRef<string>(value);
  const onChangeRef = useRef(onChange);
  const onFocusRef = useRef(onFocus);
  const onTextSelectRef = useRef(onTextSelect);
  onChangeRef.current = onChange;
  onFocusRef.current = onFocus;
  onTextSelectRef.current = onTextSelect;

  const editor = useEditor({
    immediatelyRender: false,
    editable: !readOnly,
    extensions: [
      StarterKit.configure({
        heading: { levels: [2, 3, 4] },
        link: {
          openOnClick: false,
          autolink: true,
          HTMLAttributes: {
            rel: 'noopener noreferrer',
            target: '_blank',
            class: styles.richLink,
          },
        },
      }),
      Table.configure({ resizable: false }),
      TableRow,
      TableHeader,
      TableCell,
      Placeholder.configure({ placeholder }),
    ],
    content: markdownToEditorHtml(value),
    editorProps: {
      attributes: {
        class: styles.wysiwygProse,
        role: 'textbox',
        'aria-multiline': 'true',
        'aria-label': ariaLabel,
      },
    },
    onFocus: () => {
      setFocused(true);
      onFocusRef.current?.();
    },
    onBlur: () => {
      setFocused(false);
    },
    onUpdate: ({ editor: ed }) => {
      const nextMd = editorHtmlToMarkdown(ed.getHTML());
      if (nextMd !== lastEmittedMdRef.current) {
        lastEmittedMdRef.current = nextMd;
        onChangeRef.current(nextMd);
      }
    },
    onSelectionUpdate: ({ editor: ed }) => {
      if (!onTextSelectRef.current) return;
      const { from, to } = ed.state.selection;
      if (to > from) {
        const selected = ed.state.doc.textBetween(from, to, ' ').trim();
        onTextSelectRef.current(selected);
      } else {
        onTextSelectRef.current('');
      }
    },
  });

  // Keep editable flag synced
  useEffect(() => {
    if (editor && editor.isEditable !== !readOnly) {
      editor.setEditable(!readOnly);
    }
  }, [editor, readOnly]);

  // Sync external changes (AI rewrites, version restore, co-author sync, doc switching)
  useEffect(() => {
    if (!editor) return;
    if (value === lastEmittedMdRef.current) return;
    lastEmittedMdRef.current = value;
    const nextHtml = markdownToEditorHtml(value);
    if (editor.getHTML() !== nextHtml) {
      editor.commands.setContent(nextHtml, { emitUpdate: false });
    }
  }, [editor, value]);

  const handleSetLink = () => {
    if (!editor) return;
    const prev = String(editor.getAttributes('link').href || '');
    const url = typeof window !== 'undefined' ? window.prompt('Enter URL (https://...)', prev) : null;
    if (url === null) return;
    const trimmed = url.trim();
    if (!trimmed) {
      editor.chain().focus().extendMarkRange('link').unsetLink().run();
      return;
    }
    if (/^https?:\/\//i.test(trimmed)) {
      editor.chain().focus().extendMarkRange('link').setLink({ href: trimmed }).run();
    }
  };

  return (
    <div className={focused ? styles.wysiwygShellFocused : styles.wysiwygShell}>
      {!readOnly && focused && editor && (
        <div
          className={styles.wysiwygToolbar}
          role='toolbar'
          aria-label={`Formatting tools for ${ariaLabel}`}
          onMouseDown={(e) => e.preventDefault()}
        >
          <button
            type='button'
            className={editor.isActive('bold') ? styles.wysiwygToolBtnActive : styles.wysiwygToolBtn}
            aria-label='Bold'
            aria-pressed={editor.isActive('bold')}
            onClick={() => editor.chain().focus().toggleBold().run()}
          >
            <Bold size={14} aria-hidden='true' />
          </button>
          <button
            type='button'
            className={editor.isActive('italic') ? styles.wysiwygToolBtnActive : styles.wysiwygToolBtn}
            aria-label='Italic'
            aria-pressed={editor.isActive('italic')}
            onClick={() => editor.chain().focus().toggleItalic().run()}
          >
            <Italic size={14} aria-hidden='true' />
          </button>
          <button
            type='button'
            className={editor.isActive('code') ? styles.wysiwygToolBtnActive : styles.wysiwygToolBtn}
            aria-label='Inline code'
            aria-pressed={editor.isActive('code')}
            onClick={() => editor.chain().focus().toggleCode().run()}
          >
            <Code size={14} aria-hidden='true' />
          </button>
          <button
            type='button'
            className={
              editor.isActive('heading', { level: 3 })
                ? styles.wysiwygToolBtnActive
                : styles.wysiwygToolBtn
            }
            aria-label='Subheading'
            aria-pressed={editor.isActive('heading', { level: 3 })}
            onClick={() => editor.chain().focus().toggleHeading({ level: 3 }).run()}
          >
            <Heading3 size={14} aria-hidden='true' />
          </button>
          <button
            type='button'
            className={
              editor.isActive('bulletList') ? styles.wysiwygToolBtnActive : styles.wysiwygToolBtn
            }
            aria-label='Bullet list'
            aria-pressed={editor.isActive('bulletList')}
            onClick={() => editor.chain().focus().toggleBulletList().run()}
          >
            <List size={14} aria-hidden='true' />
          </button>
          <button
            type='button'
            className={
              editor.isActive('orderedList') ? styles.wysiwygToolBtnActive : styles.wysiwygToolBtn
            }
            aria-label='Numbered list'
            aria-pressed={editor.isActive('orderedList')}
            onClick={() => editor.chain().focus().toggleOrderedList().run()}
          >
            <ListOrdered size={14} aria-hidden='true' />
          </button>
          <button
            type='button'
            className={editor.isActive('link') ? styles.wysiwygToolBtnActive : styles.wysiwygToolBtn}
            aria-label='Add or edit link'
            aria-pressed={editor.isActive('link')}
            onClick={handleSetLink}
          >
            <Link2 size={14} aria-hidden='true' />
          </button>
        </div>
      )}
      <EditorContent editor={editor} />
    </div>
  );
}
