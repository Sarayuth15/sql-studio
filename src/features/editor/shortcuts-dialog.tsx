"use client";

import { Keyboard } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";

const SHORTCUTS: [string, string][] = [
  ["Ctrl/Cmd + Enter", "Run the selection, or the whole tab"],
  ["Shift + Alt + F", "Format SQL"],
  ["Ctrl/Cmd + S", "Save the tab as a snippet"],
  ["Ctrl/Cmd + F", "Find"],
  ["Ctrl/Cmd + H (Alt+Cmd+F on macOS)", "Find and replace"],
  ["Ctrl/Cmd + /", "Toggle line comment"],
  ["Ctrl/Cmd + Shift + [ / ]", "Fold / unfold region"],
  ["Ctrl + Space", "Trigger autocomplete"],
  ["Alt + Up / Down", "Move line up / down"],
  ["F1", "Command palette"],
];

export function ShortcutsDialog() {
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button variant="ghost" size="sm" aria-label="Keyboard shortcuts">
          <Keyboard />
          <span className="hidden xl:inline">Shortcuts</span>
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Keyboard shortcuts</DialogTitle>
          <DialogDescription>Shortcuts work while the editor has focus.</DialogDescription>
        </DialogHeader>
        <table className="w-full text-sm">
          <tbody>
            {SHORTCUTS.map(([keys, action]) => (
              <tr key={keys} className="border-b last:border-0">
                <td className="py-1.5 pr-4">
                  <kbd className="bg-muted rounded border px-1.5 py-0.5 font-mono text-xs">
                    {keys}
                  </kbd>
                </td>
                <td className="text-muted-foreground py-1.5">{action}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </DialogContent>
    </Dialog>
  );
}
