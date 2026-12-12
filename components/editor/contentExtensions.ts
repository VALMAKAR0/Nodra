import StarterKit from "@tiptap/starter-kit";
import Highlight from "@tiptap/extension-highlight";
import { Color, TextStyle } from "@tiptap/extension-text-style";
import { TaskItem, TaskList } from "@tiptap/extension-list";
import { Table, TableCell, TableHeader, TableRow } from "@tiptap/extension-table";
import { Details, DetailsContent, DetailsSummary } from "@tiptap/extension-details";
import { AttachedImage, Callout, FileAttachment, mathExtensions } from "@/components/editor/extensions";
import { DrawingNode } from "@/components/editor/drawingNode";
import { FreehandNode } from "@/components/editor/freehandNode";
import { MindmapNode } from "@/components/editor/mindmapNode";
import { Hashtags, PageLink } from "@/components/editor/links";
import { Indent, SizedRule, StyledOrderedList, TocNode } from "@/components/editor/textExtras";

/** Alle Knoten und Formate des Seiteninhalts. Gleiches Schema für Editor und Import. */
export const contentExtensions = () => [
  StarterKit.configure({
    undoRedo: false,
    orderedList: false,
    horizontalRule: false,
    link: { openOnClick: false, autolink: true, HTMLAttributes: { rel: "noopener noreferrer nofollow", target: "_blank" } },
  }),
  Highlight.configure({ multicolor: true }),
  TextStyle,
  Color,
  TaskList,
  TaskItem.configure({ nested: true }),
  Table.configure({ resizable: false }),
  TableRow,
  TableHeader,
  TableCell,
  AttachedImage,
  FileAttachment,
  Callout,
  Details.configure({ persist: true }),
  DetailsSummary,
  DetailsContent,
  ...mathExtensions,
  DrawingNode,
  FreehandNode,
  MindmapNode,
  PageLink,
  Hashtags,
  StyledOrderedList,
  SizedRule,
  TocNode,
  Indent,
];
