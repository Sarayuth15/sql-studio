"use client";

import { useEffect, useRef } from "react";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { toast } from "sonner";
import { DialectSelect } from "@/components/common/dialect-select";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import type { FolderRecord, SnippetRecord } from "@/lib/db";
import { errorMessage } from "@/lib/utils";
import { dialectSchema } from "@/schemas/common";
import { tagSchema } from "@/schemas/snippets";
import type { DialectId } from "@/types/sql";
import { createSnippet, parseTagInput, updateSnippet } from "./repository";

const formSchema = z.object({
  title: z
    .string()
    .trim()
    .min(1, "Title is required")
    .max(120, "Title must be 120 characters or fewer"),
  description: z.string().trim().max(500, "Description must be 500 characters or fewer"),
  sql: z
    .string()
    .refine((v) => v.trim().length > 0, "SQL is required")
    .refine((v) => v.length <= 1_000_000, "Snippets are limited to 1 MB"),
  dialect: dialectSchema,
  folderId: z.string(),
  tags: z
    .string()
    .max(500)
    .refine(
      (v) => parseTagInput(v).every((t) => tagSchema.safeParse(t).success),
      "Tags may contain letters, numbers, spaces, '-' and '_' (max 32 characters each)",
    )
    .refine((v) => parseTagInput(v).length <= 20, "Use at most 20 tags"),
  favorite: z.boolean(),
});

type FormValues = z.infer<typeof formSchema>;
const UNFILED = "__unfiled__";

export function SnippetFormDialog({
  open,
  onOpenChange,
  snippet,
  initial,
  folders,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Existing snippet to edit; omit to create a new one. */
  snippet?: SnippetRecord | null;
  initial?: { sql?: string; dialect?: DialectId; title?: string; folderId?: string | null };
  folders: FolderRecord[];
  onSaved?: (snippet: SnippetRecord) => void;
}) {
  const form = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      title: "",
      description: "",
      sql: "",
      dialect: "postgresql",
      folderId: UNFILED,
      tags: "",
      favorite: false,
    },
  });

  // Reset only when the dialog opens, so re-renders of the parent never wipe what the user typed.
  const wasOpen = useRef(false);
  useEffect(() => {
    const justOpened = open && !wasOpen.current;
    wasOpen.current = open;
    if (!justOpened) return;
    form.reset({
      title: snippet?.title ?? initial?.title ?? "",
      description: snippet?.description ?? "",
      sql: snippet?.sql ?? initial?.sql ?? "",
      dialect: snippet?.dialect ?? initial?.dialect ?? "postgresql",
      folderId: snippet?.folderId ?? initial?.folderId ?? UNFILED,
      tags: snippet?.tags.join(", ") ?? "",
      favorite: snippet?.favorite ?? false,
    });
  }, [open, snippet, initial, form]);

  const onSubmit = form.handleSubmit(async (values) => {
    const payload = {
      title: values.title,
      description: values.description,
      sql: values.sql,
      dialect: values.dialect,
      folderId: values.folderId === UNFILED ? null : values.folderId,
      tags: parseTagInput(values.tags),
      favorite: values.favorite,
    };
    try {
      const saved = snippet
        ? await updateSnippet(snippet.id, payload)
        : await createSnippet(payload);
      toast.success(snippet ? "Snippet updated" : "Snippet saved");
      onSaved?.(saved);
      onOpenChange(false);
    } catch (error) {
      toast.error(errorMessage(error));
    }
  });

  const errors = form.formState.errors;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{snippet ? "Edit snippet" : "Save snippet"}</DialogTitle>
          <DialogDescription>Snippets are stored in this browser (IndexedDB).</DialogDescription>
        </DialogHeader>
        <form onSubmit={onSubmit} className="grid gap-4" noValidate>
          <div className="grid gap-1.5">
            <Label htmlFor="snippet-title">Title</Label>
            <Input id="snippet-title" aria-invalid={!!errors.title} {...form.register("title")} />
            {errors.title && <p className="text-destructive text-xs">{errors.title.message}</p>}
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="snippet-description">Description</Label>
            <Input
              id="snippet-description"
              aria-invalid={!!errors.description}
              {...form.register("description")}
            />
            {errors.description && (
              <p className="text-destructive text-xs">{errors.description.message}</p>
            )}
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="grid gap-1.5">
              <Label htmlFor="snippet-dialect">Dialect</Label>
              <Controller
                control={form.control}
                name="dialect"
                render={({ field }) => (
                  <DialectSelect
                    id="snippet-dialect"
                    value={field.value}
                    onChange={field.onChange}
                    size="default"
                    className="w-full"
                  />
                )}
              />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="snippet-folder">Folder</Label>
              <Controller
                control={form.control}
                name="folderId"
                render={({ field }) => (
                  <Select value={field.value} onValueChange={field.onChange}>
                    <SelectTrigger id="snippet-folder" className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value={UNFILED}>Unfiled</SelectItem>
                      {folders.map((f) => (
                        <SelectItem key={f.id} value={f.id}>
                          {f.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
            </div>
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="snippet-tags">Tags (comma separated)</Label>
            <Input
              id="snippet-tags"
              placeholder="reports, joins"
              aria-invalid={!!errors.tags}
              {...form.register("tags")}
            />
            {errors.tags && <p className="text-destructive text-xs">{errors.tags.message}</p>}
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="snippet-sql">SQL</Label>
            <Textarea
              id="snippet-sql"
              rows={8}
              className="font-mono text-xs"
              spellCheck={false}
              aria-invalid={!!errors.sql}
              {...form.register("sql")}
            />
            {errors.sql && <p className="text-destructive text-xs">{errors.sql.message}</p>}
          </div>
          <Controller
            control={form.control}
            name="favorite"
            render={({ field }) => (
              <Label className="font-normal">
                <Checkbox
                  checked={field.value}
                  onCheckedChange={(v) => field.onChange(v === true)}
                />
                Mark as favorite
              </Label>
            )}
          />
          <DialogFooter>
            <Button variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={form.formState.isSubmitting}>
              {snippet ? "Save changes" : "Save snippet"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
