"use client";

import { useRef, useState } from "react";
import { KeyRound, Link2 } from "lucide-react";
import type { SchemaProject } from "@/schemas/schema-project";

const BOX_WIDTH = 230;
const HEADER = 32;
const ROW = 22;

/**
 * Visual overview of tables and relationships. Tables can be dragged; positions
 * are saved with the project. Rendered with SVG/DOM only (no HTML injection).
 */
export function SchemaDiagram({
  project,
  onMove,
}: {
  project: SchemaProject;
  onMove: (tableId: string, position: { x: number; y: number }) => void;
}) {
  const [drag, setDrag] = useState<{
    id: string;
    dx: number;
    dy: number;
    x: number;
    y: number;
  } | null>(null);
  const container = useRef<HTMLDivElement>(null);

  const positionOf = (id: string) => {
    if (drag?.id === id) return { x: drag.x, y: drag.y };
    return project.tables.find((t) => t.id === id)?.position ?? { x: 0, y: 0 };
  };

  const height = Math.max(
    400,
    ...project.tables.map((t) => positionOf(t.id).y + HEADER + t.columns.length * ROW + 40),
  );
  const width = Math.max(800, ...project.tables.map((t) => positionOf(t.id).x + BOX_WIDTH + 40));

  const anchor = (tableId: string, columnId: string, side: "left" | "right") => {
    const table = project.tables.find((t) => t.id === tableId);
    const index = Math.max(0, table?.columns.findIndex((c) => c.id === columnId) ?? 0);
    const p = positionOf(tableId);
    return { x: p.x + (side === "right" ? BOX_WIDTH : 0), y: p.y + HEADER + index * ROW + ROW / 2 };
  };

  if (project.tables.length === 0) {
    return <p className="text-muted-foreground p-6 text-sm">Add a table to see the diagram.</p>;
  }

  return (
    <div
      ref={container}
      className="relative overflow-auto rounded-lg border bg-[radial-gradient(circle,var(--border)_1px,transparent_1px)] [background-size:16px_16px]"
      style={{ height: 560 }}
      onPointerMove={(e) => {
        if (!drag || !container.current) return;
        const rect = container.current.getBoundingClientRect();
        const x = Math.max(
          0,
          Math.round(e.clientX - rect.left + container.current.scrollLeft - drag.dx),
        );
        const y = Math.max(
          0,
          Math.round(e.clientY - rect.top + container.current.scrollTop - drag.dy),
        );
        setDrag({ ...drag, x, y });
      }}
      onPointerUp={() => {
        if (drag) onMove(drag.id, { x: drag.x, y: drag.y });
        setDrag(null);
      }}
      onPointerLeave={() => {
        if (drag) onMove(drag.id, { x: drag.x, y: drag.y });
        setDrag(null);
      }}
      role="img"
      aria-label={`Schema diagram with ${project.tables.length} tables and ${project.relationships.length} relationships`}
    >
      <svg
        className="pointer-events-none absolute top-0 left-0"
        width={width}
        height={height}
        aria-hidden
      >
        {project.relationships.map((rel) => {
          const fromPos = positionOf(rel.fromTable);
          const toPos = positionOf(rel.toTable);
          const fromRight = fromPos.x + BOX_WIDTH / 2 < toPos.x + BOX_WIDTH / 2;
          const a = anchor(rel.fromTable, rel.fromColumn, fromRight ? "right" : "left");
          const b = anchor(rel.toTable, rel.toColumn, fromRight ? "left" : "right");
          const self = rel.fromTable === rel.toTable;
          const bend = self ? 60 : Math.max(40, Math.abs(b.x - a.x) / 2);
          const d = self
            ? `M ${a.x} ${a.y} C ${a.x + bend} ${a.y}, ${a.x + bend} ${anchor(rel.toTable, rel.toColumn, "right").y}, ${anchor(rel.toTable, rel.toColumn, "right").x} ${anchor(rel.toTable, rel.toColumn, "right").y}`
            : `M ${a.x} ${a.y} C ${a.x + (fromRight ? bend : -bend)} ${a.y}, ${b.x + (fromRight ? -bend : bend)} ${b.y}, ${b.x} ${b.y}`;
          return (
            <g key={rel.id}>
              <path d={d} fill="none" stroke="var(--primary)" strokeWidth={1.5} opacity={0.7} />
              <circle cx={b.x} cy={b.y} r={3.5} fill="var(--primary)" />
            </g>
          );
        })}
      </svg>
      {project.tables.map((table) => {
        const p = positionOf(table.id);
        const fkColumns = new Set(
          project.relationships.filter((r) => r.fromTable === table.id).map((r) => r.fromColumn),
        );
        return (
          <div
            key={table.id}
            className="bg-card absolute rounded-md border shadow-sm select-none"
            style={{ left: p.x, top: p.y, width: BOX_WIDTH }}
          >
            <div
              className="bg-primary/10 flex cursor-grab items-center rounded-t-md border-b px-2 font-mono text-xs font-semibold active:cursor-grabbing"
              style={{ height: HEADER }}
              onPointerDown={(e) => {
                const rect = (e.currentTarget.parentElement as HTMLElement).getBoundingClientRect();
                setDrag({
                  id: table.id,
                  dx: e.clientX - rect.left,
                  dy: e.clientY - rect.top,
                  x: p.x,
                  y: p.y,
                });
              }}
            >
              {table.name}
            </div>
            {table.columns.map((c) => (
              <div
                key={c.id}
                className="flex items-center gap-1.5 px-2 font-mono text-[11px]"
                style={{ height: ROW }}
              >
                {c.primaryKey ? (
                  <KeyRound className="text-warning size-3" aria-label="Primary key" />
                ) : fkColumns.has(c.id) ? (
                  <Link2 className="text-primary size-3" aria-label="Foreign key" />
                ) : (
                  <span className="w-3" />
                )}
                <span className="truncate">{c.name}</span>
                <span className="text-muted-foreground ml-auto truncate">
                  {c.type}
                  {c.length ? `(${c.length})` : ""}
                  {!c.nullable && !c.primaryKey ? " !" : ""}
                </span>
              </div>
            ))}
          </div>
        );
      })}
    </div>
  );
}
