import StarterKit from "@tiptap/starter-kit";
import Highlight from "@tiptap/extension-highlight";
import { Color, TextStyle } from "@tiptap/extension-text-style";
import { TaskItem, TaskList } from "@tiptap/extension-list";
import { TableRow } from "@tiptap/extension-table";
import { StyledCell, StyledHeader, StyledTable } from "@/components/editor/tableExtras";
import { Details, DetailsContent, DetailsSummary } from "@tiptap/extension-details";
import { AttachedImage, Callout, FileAttachment, mathExtensions } from "@/components/editor/extensions";
import { DrawingNode } from "@/components/editor/drawingNode";
import { FreehandNode } from "@/components/editor/freehandNode";
import { MindmapNode } from "@/components/editor/mindmapNode";
import { Hashtags, PageLink } from "@/components/editor/links";
import { ChoiceNode } from "@/components/editor/choiceNode";
import { Arrows, BlockAlign, Indent, LineBreaks, SideNote, SizedRule, StyledOrderedList, TocNode } from "@/components/editor/textExtras";

/** Alle Knoten und Formate des Seiteninhalts. Gleiches Schema für Editor und Import. */
export const contentExtensions = () => [
  StarterKit.configure({
    undoRedo: false,
    orderedList: false,
    horizontalRule: false,
    link: { openOnClick: false, autolink: true, HTMLAttributes: { rel: "noopener noreferrer nofollow", target: "_blank" } },
  }),
  LineBreaks,
  SideNote,
  Highlight.configure({ multicolor: true }),
  TextStyle,
  Color,
  TaskList,
  TaskItem.configure({ nested: true }),
  StyledTable.configure({ resizable: true, cellMinWidth: 60 }),
  TableRow,
  StyledHeader,
  StyledCell,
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
  BlockAlign,
  ChoiceNode,
  Arrows,
];
