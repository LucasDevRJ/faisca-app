import { Fragment } from 'react';
import { Link } from 'react-router';
import { LongText } from '../../components/ui/long-text';
import { recordLinkHref } from './record-links-format';
import { mentionLabel, mentionsInField, useMentionLinks, type MentionSource } from './use-record-mentions';

export function MentionedLongText({ text, field, source }: { text: string; field: string; source: MentionSource }) {
  const links = useMentionLinks(source);
  const mentions = links.isSuccess && !(source.readOnly && links.isFetching) ? mentionsInField(links.data, source, field) : [];
  return <LongText text={text} renderText={(visible) => {
    if (!mentions.length) return visible;
    const limit = visible === text ? text.length : visible.length - 1;
    let offset = 0;
    return <>{mentions.filter((item) => item.offset <= limit).map((item) => {
      const before = visible.slice(offset, item.offset);
      offset = item.offset;
      return <Fragment key={item.key}>{before}<Link to={recordLinkHref(item.target, source.patientId)}
        className="mx-1 inline-block min-h-11 max-w-full cursor-pointer rounded-md bg-primary/15 px-2 py-2.5 text-sm font-medium text-primary-text no-underline [overflow-wrap:anywhere] focus-visible:outline-2 focus-visible:outline-primary-text"
        aria-label={`Abrir ${mentionLabel(item)}`}>{mentionLabel(item)} <span aria-hidden="true">›</span></Link></Fragment>;
    })}{visible.slice(offset)}</>;
  }} />;
}
