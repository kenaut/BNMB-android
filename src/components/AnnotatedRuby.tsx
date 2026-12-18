import type { CSSProperties, ReactNode } from "react";

/**
 * 振假名渲染：题库把注音写成「[汉字](假名)」，如
 * 「[私](わたし)は[先生](せんせい)に[作文](さくぶん)を（　）。」
 * 关闭振假名时直接显示去掉注音的原文。
 */
const RUBY_PATTERN = /\[([^\]]+)\]\(([ぁ-ゖー]+)\)/g;

/** 去掉注音标记，还原为纯日语文本 */
export function stripRuby(annotated: string): string {
  return annotated.replace(RUBY_PATTERN, "$1");
}

interface AnnotatedRubyProps {
  /** 带注音文本；为空时使用 fallback */
  annotated?: string;
  /** 原文（没有注音数据时显示） */
  fallback: string;
  /** 是否显示振假名（跟随做题偏好） */
  showReading?: boolean;
  className?: string;
  style?: CSSProperties;
}

/** 按注音标记切分并渲染 <ruby> */
export default function AnnotatedRuby({
  annotated,
  fallback,
  showReading = true,
  className,
  style,
}: AnnotatedRubyProps) {
  const text = annotated && annotated.trim() !== "" ? annotated : fallback;
  if (!showReading) {
    return (
      <span className={className} style={style}>
        {stripRuby(text)}
      </span>
    );
  }

  const pattern = new RegExp(RUBY_PATTERN.source, "g");
  const nodes: ReactNode[] = [];
  let last = 0;
  let match: RegExpExecArray | null;
  let key = 0;
  while ((match = pattern.exec(text)) !== null) {
    if (match.index > last) {
      nodes.push(<span key={key++}>{text.slice(last, match.index)}</span>);
    }
    nodes.push(
      <ruby key={key++}>
        {match[1]}
        <rt>{match[2]}</rt>
      </ruby>,
    );
    last = match.index + match[0].length;
  }
  if (last < text.length) nodes.push(<span key={key++}>{text.slice(last)}</span>);

  return (
    <span className={className} style={style}>
      {nodes}
    </span>
  );
}
