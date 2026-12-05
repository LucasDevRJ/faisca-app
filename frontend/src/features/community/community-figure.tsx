import { CommunityOwnBadge } from './community-own-badge';
import { communityShapes, communityTones, readCommunityAvatar, type CommunityAvatarKey } from './community-figures';

export function CommunityFigure({ avatarKey, small = false }: { avatarKey?: CommunityAvatarKey | null; small?: boolean }) {
  const avatar = readCommunityAvatar(avatarKey);
  const classes = avatar ? communityTones[avatar.tone].classes : 'bg-bg text-muted';
  const path = avatar ? communityShapes[avatar.shape].path : 'M12 2c.8 6 3.9 9.2 10 10-6.1.8-9.2 3.9-10 10-.8-6.1-3.9-9.2-10-10 6.1-.8 9.2-4 10-10Z';

  return (
    <span aria-hidden="true" data-community-figure={avatarKey ?? 'default'} className={`grid shrink-0 place-items-center rounded-full ${small ? 'size-8' : 'size-11'} ${classes}`}>
      <svg className={small ? 'size-4' : 'size-6'} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round">
        <path d={path} />
      </svg>
    </span>
  );
}

export function CommunityFeedAuthor({ name, avatarKey, isOwn, deleted }: {
  name: string;
  avatarKey?: CommunityAvatarKey | null;
  isOwn?: boolean;
  deleted: boolean;
}) {
  return (
    <div className="flex min-w-0 items-center gap-2">
      {!deleted && <CommunityFigure avatarKey={avatarKey} small />}
      <p className="min-w-0 font-semibold [overflow-wrap:anywhere]">{name}<CommunityOwnBadge isOwn={isOwn} /></p>
    </div>
  );
}
