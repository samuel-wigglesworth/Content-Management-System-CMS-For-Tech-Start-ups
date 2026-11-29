import { useEffect, useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { useForm } from "react-hook-form";
import { toast } from "react-toastify";
import { ArrowLeftIcon } from "@heroicons/react/24/outline";
import api from "../lib/api";

export default function PostEditorPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const isEdit = !!id;
  const [categories, setCategories] = useState([]);
  const [saving, setSaving] = useState(false);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isDirty },
  } = useForm({
    defaultValues: {
      title: "",
      excerpt: "",
      content: "",
      status: "draft",
      type: "article",
      category_id: "",
      tags: "",
      seo_title: "",
      seo_description: "",
    },
  });

  // Load categories + existing post
  useEffect(() => {
    api.get("/categories").then(({ data }) => setCategories(data.data));

    if (isEdit) {
      api.get(`/posts/${id}`).then(({ data }) => {
        const p = data.data;
        reset({
          title: p.title,
          excerpt: p.excerpt || "",
          content: p.content,
          status: p.status,
          type: p.type,
          category_id: p.category_id || "",
          tags: p.tags?.map((t) => t.name).join(", ") || "",
          seo_title: p.seo_title || "",
          seo_description: p.seo_description || "",
        });
      });
    }
  }, [id, isEdit, reset]);

  async function onSubmit(values) {
    setSaving(true);
    try {
      const payload = {
        ...values,
        tags: values.tags
          ? values.tags.split(",").map((t) => t.trim()).filter(Boolean)
          : [],
        category_id: values.category_id || null,
      };

      if (isEdit) {
        await api.put(`/posts/${id}`, payload);
        toast.success("Post updated");
      } else {
        await api.post("/posts", payload);
        toast.success("Post created");
        navigate("/posts");
      }
    } catch (err) {
      toast.error(err.response?.data?.error || "Failed to save post");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="max-w-4xl space-y-6">
      {/* Header */}
      <div className="flex items-center gap-4">
        <button onClick={() => navigate("/posts")} className="btn-secondary p-2" aria-label="Back">
          <ArrowLeftIcon className="h-4 w-4" />
        </button>
        <h1 className="text-2xl font-bold text-gray-900">
          {isEdit ? "Edit Post" : "New Post"}
        </h1>
      </div>

      <form onSubmit={handleSubmit(onSubmit)} className="space-y-6">
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Left - main content */}
          <div className="lg:col-span-2 space-y-5">
            <div className="card space-y-4">
              <div>
                <label className="label" htmlFor="title">Title *</label>
                <input
                  id="title"
                  className="input text-lg font-medium"
                  placeholder="Post title..."
                  {...register("title", { required: "Title is required" })}
                />
                {errors.title && <p className="mt-1 text-xs text-red-600">{errors.title.message}</p>}
              </div>

              <div>
                <label className="label" htmlFor="excerpt">Excerpt</label>
                <textarea
                  id="excerpt"
                  rows={2}
                  className="input resize-none"
                  placeholder="Short summary displayed in lists..."
                  {...register("excerpt")}
                />
              </div>

              <div>
                <label className="label" htmlFor="content">Content *</label>
                <textarea
                  id="content"
                  rows={16}
                  className="input resize-y font-mono text-sm"
                  placeholder="Write your content here (Markdown supported)..."
                  {...register("content", { required: "Content is required" })}
                />
                {errors.content && <p className="mt-1 text-xs text-red-600">{errors.content.message}</p>}
              </div>
            </div>

            {/* SEO */}
            <div className="card space-y-4">
              <h2 className="font-semibold text-gray-800">SEO</h2>
              <div>
                <label className="label" htmlFor="seo_title">SEO Title</label>
                <input id="seo_title" className="input" placeholder="Custom title for search engines..." {...register("seo_title")} />
              </div>
              <div>
                <label className="label" htmlFor="seo_description">SEO Description</label>
                <textarea id="seo_description" rows={2} className="input resize-none"
                  placeholder="Meta description (150-160 chars)..."
                  {...register("seo_description")} />
              </div>
            </div>
          </div>

          {/* Right - metadata */}
          <div className="space-y-5">
            <div className="card space-y-4">
              <h2 className="font-semibold text-gray-800">Publish</h2>

              <div>
                <label className="label" htmlFor="status">Status</label>
                <select id="status" className="input" {...register("status")}>
                  <option value="draft">Draft</option>
                  <option value="published">Published</option>
                  <option value="archived">Archived</option>
                </select>
              </div>

              <div>
                <label className="label" htmlFor="type">Type</label>
                <select id="type" className="input" {...register("type")}>
                  <option value="article">Article</option>
                  <option value="page">Page</option>
                  <option value="marketing">Marketing</option>
                </select>
              </div>

              <div>
                <label className="label" htmlFor="category_id">Category</label>
                <select id="category_id" className="input" {...register("category_id")}>
                  <option value="">- None -</option>
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="label" htmlFor="tags">Tags</label>
                <input
                  id="tags"
                  className="input"
                  placeholder="tech, aws, cloud (comma-separated)"
                  {...register("tags")}
                />
              </div>

              <div className="pt-2 space-y-2">
                <button
                  type="submit"
                  disabled={saving || !isDirty}
                  className="btn-primary w-full"
                >
                  {saving ? "Saving..." : isEdit ? "Update Post" : "Create Post"}
                </button>
                <button
                  type="button"
                  onClick={() => navigate("/posts")}
                  className="btn-secondary w-full"
                >
                  Cancel
                </button>
              </div>
            </div>
          </div>
        </div>
      </form>
    </div>
  );
}
