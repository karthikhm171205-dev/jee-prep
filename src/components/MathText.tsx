"use client";

import React, { useMemo } from "react";
import katex from "katex";

interface MathTextProps {
  text: string;
  className?: string;
}

type Segment =
  | { type: "text"; content: string }
  | { type: "inline-math"; content: string }
  | { type: "display-math"; content: string };

function tokenizeLatex(input: string): Segment[] {
  const segments: Segment[] = [];
  // Match $$...$$, \[...\], $...$, \(...\)
  const regex =
    /(\$\$[\s\S]*?\$\$|\\\[[\s\S]*?\\\]|\\\([\s\S]*?\\\)|\$(?:\\.|[^$\n])+?\$)/g;

  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(input)) !== null) {
    if (match.index > lastIndex) {
      segments.push({
        type: "text",
        content: input.slice(lastIndex, match.index),
      });
    }

    const token = match[0];
    if (token.startsWith("$$") && token.endsWith("$$")) {
      segments.push({
        type: "display-math",
        content: token.slice(2, -2).trim(),
      });
    } else if (token.startsWith("\\[") && token.endsWith("\\]")) {
      segments.push({
        type: "display-math",
        content: token.slice(2, -2).trim(),
      });
    } else if (token.startsWith("\\(") && token.endsWith("\\)")) {
      segments.push({
        type: "inline-math",
        content: token.slice(2, -2).trim(),
      });
    } else if (token.startsWith("$") && token.endsWith("$")) {
      segments.push({
        type: "inline-math",
        content: token.slice(1, -1).trim(),
      });
    }

    lastIndex = regex.lastIndex;
  }

  if (lastIndex < input.length) {
    segments.push({
      type: "text",
      content: input.slice(lastIndex),
    });
  }

  return segments;
}

function renderPlainMarkdown(text: string): React.ReactNode[] {
  const lines = text.split("\n");
  const nodes: React.ReactNode[] = [];

  lines.forEach((line, lineIdx) => {
    const parts = line.split(/(\*\*[^*]+\*\*|\*[^*]+\*)/g);
    const lineNodes = parts.map((part, idx) => {
      if (part.startsWith("**") && part.endsWith("**")) {
        return (
          <strong key={idx} className="font-semibold">
            {part.slice(2, -2)}
          </strong>
        );
      }
      if (part.startsWith("*") && part.endsWith("*") && part.length > 2) {
        return (
          <em key={idx} className="italic">
            {part.slice(1, -1)}
          </em>
        );
      }
      return <React.Fragment key={idx}>{part}</React.Fragment>;
    });

    nodes.push(<React.Fragment key={`l-${lineIdx}`}>{lineNodes}</React.Fragment>);
    if (lineIdx < lines.length - 1) {
      nodes.push(<br key={`br-${lineIdx}`} />);
    }
  });

  return nodes;
}

export function MathText({ text, className = "" }: MathTextProps) {
  const segments = useMemo(() => tokenizeLatex(text ?? ""), [text]);

  return (
    <span className={`leading-relaxed ${className}`}>
      {segments.map((seg, index) => {
        if (seg.type === "text") {
          return (
            <React.Fragment key={index}>
              {renderPlainMarkdown(seg.content)}
            </React.Fragment>
          );
        }

        const html = katex.renderToString(seg.content, {
          displayMode: seg.type === "display-math",
          throwOnError: false,
          strict: false,
        });

        if (seg.type === "display-math") {
          return (
            <span
              key={index}
              className="my-2 block overflow-x-auto py-1 text-center"
              dangerouslySetInnerHTML={{ __html: html }}
            />
          );
        }

        return (
          <span
            key={index}
            className="inline-block align-middle"
            dangerouslySetInnerHTML={{ __html: html }}
          />
        );
      })}
    </span>
  );
}
