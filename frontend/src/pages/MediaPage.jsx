import { useEffect, useState, useRef, useCallback } from "react";
import { toast } from "react-toastify";
import { CloudArrowUpIcon, TrashIcon, ClipboardIcon } from "@heroicons/react/24/outline";
import api from "../lib/api";

const MEDIA_TYPES = {
  "image/jpeg": "IMG",
  "image/png":  "IMG",
  "image/webp": "IMG",
  "image/gif":  "IMG",
  "application/pdf": "PDF",
  "video/mp4":  "VID",
  "video/webm": "VID",
};

export default function MediaPage() {
  const [media, setMedia] = useState([]);
  const [meta, setMeta] = useState({ total: 0, pages: 1 });
  const [page, setPage] = useState(1);
  const [uploading, setUploading] = useState(false);
  const [dragging, setDragging] = useState(false);
  const inputRef = useRef();

  const load = useCallback(async () => {
    try {
      const { data } = await api.get(`/media?page=${page}&limit=24`);
      setMedia(data.data);
      setMeta(data.meta);
    } catch {
      toast.error("Failed to load media");
    }
  }, [page]);

  useEffect(() => { load(); }, [load]);

  async function uploadFiles(files) {
    if (!files?.length) return;
    const form = new FormData();
    Array.from(files).forEach((f) => form.append("files", f));

    setUploading(true);
    try {
      await api.post("/media", form, { headers: { "Content-Type": "multipart/form-data" } });
      toast.success(`${files.length} file(s) uploaded`);
      load();
    } catch (err) {
      toast.error(err.response?.data?.error || "Upload failed");
    } finally {
      setUploading(false);
    }
  }

  async function deleteMedia(item) {
    if (!window.confirm(`Delete "${item.original_name}"?`)) return;
    try {
      await api.delete(`/media/${item.id}`);
      toast.success("Deleted");
      load();
    } catch {
      toast.error("Failed to delete");
    }
  }

  function copyUrl(url) {
    navigator.clipboard.writeText(url);
    toast.success("URL copied to clipboard");
  }

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold text-gray-900">Media Library</h1>

      {/* Drop zone */}
      <div
        role="button"
        tabIndex={0}
        aria-label="Upload files by clicking or dropping"
        className={`border-2 border-dashed rounded-xl p-10 text-center transition-colors cursor-pointer
          ${dragging ? "border-brand-500 bg-brand-50" : "border-gray-300 hover:border-brand-400 bg-white"}`}
        onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => { e.preventDefault(); setDragging(false); uploadFiles(e.dataTransfer.files); }}
        onClick={() => inputRef.current?.click()}
        onKeyDown={(e) => e.key === "Enter" && inputRef.current?.click()}
      >
        <CloudArrowUpIcon className="h-10 w-10 text-gray-400 mx-auto mb-3" />
        <p className="text-sm font-medium text-gray-700">
          {uploading ? "Uploading..." : "Drag files here or click to upload"}
        </p>
        <p className="text-xs text-gray-400 mt-1">Images, PDFs, Videos - max 50 MB each</p>
        <input
          ref={inputRef}
          type="file"
          multiple
          accept="image/*,application/pdf,video/mp4,video/webm"
          className="hidden"
          onChange={(e) => uploadFiles(e.target.files)}
        />
      </div>

      {/* Stats */}
      <p className="text-sm text-gray-500">{meta.total} assets total</p>

      {/* Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-3">
        {media.map((item) => (
          <div key={item.id} className="group relative bg-white rounded-lg border border-gray-100 overflow-hidden shadow-sm hover:shadow-md transition-shadow">
            {item.mime_type.startsWith("image/") ? (
              <img
                src={item.url}
                alt={item.alt_text || item.original_name}
                className="w-full h-24 object-cover"
                loading="lazy"
              />
            ) : (
              <div className="w-full h-24 flex items-center justify-center bg-gray-50 text-3xl">
                {MEDIA_TYPES[item.mime_type] ?? "FILE"}
              </div>
            )}
            <div className="p-2">
              <p className="text-xs text-gray-600 truncate">{item.original_name}</p>
              <p className="text-xs text-gray-400">{formatBytes(item.size)}</p>
            </div>
            {/* Hover actions */}
            <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-2">
              <button
                onClick={() => copyUrl(item.url)}
                className="p-2 bg-white rounded-lg text-gray-700 hover:text-brand-600"
                aria-label="Copy URL"
              >
                <ClipboardIcon className="h-4 w-4" />
              </button>
              <button
                onClick={() => deleteMedia(item)}
                className="p-2 bg-white rounded-lg text-gray-700 hover:text-red-600"
                aria-label="Delete"
              >
                <TrashIcon className="h-4 w-4" />
              </button>
            </div>
          </div>
        ))}
      </div>

      {/* Pagination */}
      {meta.pages > 1 && (
        <div className="flex justify-center gap-2">
          <button className="btn-secondary" disabled={page === 1} onClick={() => setPage((p) => p - 1)}>
            Previous
          </button>
          <button className="btn-secondary" disabled={page === meta.pages} onClick={() => setPage((p) => p + 1)}>
            Next
          </button>
        </div>
      )}
    </div>
  );
}

function formatBytes(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 ** 2) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1024 ** 2).toFixed(1)} MB`;
}
