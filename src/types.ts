export interface OutlineItem {
  title: string;
  pageIndex: number; // 0-based index
  children: OutlineItem[];
}

export interface SplitRange {
  id: string;
  name: string;
  rangeStr: string; // e.g. "1-3", "4-5"
}

export interface MergeItem {
  id: string;
  file: File;
  name: string;
  size: number;
  pageCount: number;
}

export interface ImageItem {
  id: string;
  file: File;
  name: string;
  size: number;
  url: string; // Object URL for preview
  width?: number;
  height?: number;
}
