export function CommunityOwnBadge({ isOwn }: { isOwn?: boolean }) {
  if (!isOwn) return null;

  return <> <span className="inline-flex rounded-full bg-primary/10 px-2 py-0.5 align-middle text-xs font-medium text-primary-text">Você</span></>;
}
