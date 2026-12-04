import { RECORD_EXAMPLES } from './record-examples';
import { FEATURE_EXAMPLES } from './feature-examples';

type GuideExample = {
  id: string;
  title: string;
  group: string;
  fields: readonly (readonly [string, string])[];
};

export function GuideExamples() {
  const examples: readonly GuideExample[] = [...RECORD_EXAMPLES, ...FEATURE_EXAMPLES];
  const groups = new Set(examples.map(({ group }) => group));

  return Array.from(groups, (group) => (
    <details key={group} className="rounded-md border border-border bg-bg px-3">
      <summary className="min-h-11 py-2 text-lg font-semibold">{group}</summary>
      <div className="space-y-2 pb-3">
        {examples.filter((example) => example.group === group).map(({ id, title, fields }) => (
          <details key={id} className="rounded-md border border-border bg-bg px-3">
            <summary className="min-h-11 py-2 font-medium">{title}</summary>
            <article id={id} tabIndex={-1} aria-label={title} className="scroll-mt-6 rounded-sm pb-3 focus-visible:outline-2 focus-visible:outline-primary">
              <dl className="space-y-2">
                {fields.map(([label, value]) => (
                  <div key={label}>
                    <dt className="font-medium">{label}</dt>
                    <dd className="text-muted">{value}</dd>
                  </div>
                ))}
              </dl>
            </article>
          </details>
        ))}
      </div>
    </details>
  ));
}
