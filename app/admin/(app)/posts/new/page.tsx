import { requireStaff } from "@/lib/admin/guard";
import { can } from "@/lib/permissions";
import { Editor } from "../../../_components/editor/Editor";
import { Denied } from "../../../_components/ui";
import { blankPost, editorRefs, permsFor } from "../_data";

export const metadata = { title: "New post", robots: { index: false, follow: false } };

export default async function NewPost() {
  const s = await requireStaff();
  if (!can(s.role, "post.create")) return <Denied what="the editor" />;
  const refs = await editorRefs();
  return <Editor initial={blankPost} {...refs} perms={permsFor(s)} />;
}
