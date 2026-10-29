import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  DocumentTextIcon,
  PhotoIcon,
  TagIcon,
  EyeIcon,
  PlusIcon,
} from "@heroicons/react/24/outline";
import api from "../lib/api";
import { useAuthStore } from "../store/authStore";

function StatCard({ label, value, icon: Icon, color }) {
  return (
    <div className="card flex items-center gap-4">
      <div className={`p-3 rounded-xl ${color}`}>
        <Icon className="h-6 w-6 text-white" />
      </div>
      <div>
        <p className="text-2xl font-bold text-gray-900">{value ?? "—"}</p>
        <p className="text-sm text-gray-500">{label}</p>
      </div>
    </div>
  );
}

export default function DashboardPage() {
  const user = useAuthStore((s) => s.user);
  const [stats, setStats] = useState({ posts: 0, published: 0, media: 0, views: 0 });
  const [recent, setRecent] = useState([]);

  useEffect(() => {
    async function load() {
      try {
        const [postsRes, mediaRes] = await Promise.all([
          api.get("/posts?limit=5"),
          api.get("/media?limit=1"),
        ]);
        const posts = postsRes.data.data;
        setRecent(posts);
        setStats({
          posts: postsRes.data.meta.total,
          published: posts.filter((p) => p.status === "published").length,
          media: mediaRes.data.meta.total,
          views: posts.reduce((sum, p) => sum + (p.view_count || 0), 0),
        });
      } catch {
        // ignore
      }
    }
    load();
  }, []);

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">
            Welcome back, {user?.name?.split(" ")[0]} 👋
          </h1>
          <p className="text-gray-500 mt-1">Here's what's happening with your content today.</p>
        </div>
        <Link to="/posts/new" className="btn-primary flex items-center gap-2">
          <PlusIcon className="h-4 w-4" />
          New Post
        </Link>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard label="Total Posts"     value={stats.posts}     icon={DocumentTextIcon} color="bg-brand-600" />
        <StatCard label="Published"       value={stats.published} icon={DocumentTextIcon} color="bg-green-500" />
        <StatCard label="Media Assets"    value={stats.media}     icon={PhotoIcon}        color="bg-purple-500" />
        <StatCard label="Total Views"     value={stats.views}     icon={EyeIcon}          color="bg-amber-500" />
      </div>

      {/* Recent posts */}
      <div className="card">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-semibold text-gray-900">Recent Posts</h2>
          <Link to="/posts" className="text-sm text-brand-600 hover:text-brand-700 font-medium">
            View all
          </Link>
        </div>

        {recent.length === 0 ? (
          <div className="text-center py-12">
            <TagIcon className="h-12 w-12 text-gray-300 mx-auto mb-3" />
            <p className="text-gray-500">No posts yet. Create your first one!</p>
            <Link to="/posts/new" className="btn-primary mt-4 inline-flex items-center gap-2">
              <PlusIcon className="h-4 w-4" />
              Create Post
            </Link>
          </div>
        ) : (
          <div className="divide-y divide-gray-50">
            {recent.map((post) => (
              <div key={post.id} className="py-3 flex items-center justify-between">
                <div className="min-w-0">
                  <p className="text-sm font-medium text-gray-900 truncate">{post.title}</p>
                  <p className="text-xs text-gray-500 mt-0.5">
                    {post.author?.name} · {new Date(post.created_at).toLocaleDateString()}
                  </p>
                </div>
                <div className="flex items-center gap-3 ml-4">
                  <StatusBadge status={post.status} />
                  <Link
                    to={`/posts/${post.id}/edit`}
                    className="text-xs text-brand-600 hover:text-brand-700 font-medium"
                  >
                    Edit
                  </Link>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function StatusBadge({ status }) {
  const colors = {
    published: "bg-green-100 text-green-700",
    draft:     "bg-yellow-100 text-yellow-700",
    archived:  "bg-gray-100 text-gray-600",
  };
  return (
    <span className={`inline-flex px-2 py-0.5 rounded-full text-xs font-medium ${colors[status] ?? colors.draft}`}>
      {status}
    </span>
  );
}
