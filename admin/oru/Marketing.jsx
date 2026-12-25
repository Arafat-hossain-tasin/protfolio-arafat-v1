import { useState } from 'react';
import { ChartNoAxesCombined, ArrowLeft, ArrowRight } from 'lucide-react';
import { Chat } from './Chat';
import { Collection } from './Records';
import { Runs } from './Automation';
import { Icon } from './common';
const goals = [
  'Marketing strategy',
  'Social post',
  'Caption and hashtags',
  'SEO brief',
  'Blog article',
  'Email campaign',
  'Audience research',
  'Competitor analysis',
  'Lead generation plan',
  'Content calendar',
  'Campaign plan',
];
function Calendar({ data, edit }) {
  const [month, page] = useState(new Date());
  const year = month.getFullYear(),
    m = month.getMonth(),
    first = new Date(year, m, 1);
  const days = Array.from({ length: new Date(year, m + 1, 0).getDate() }, (_, i) =>
    [year, String(m + 1).padStart(2, '0'), String(i + 1).padStart(2, '0')].join('-'),
  );
  return (
    <section className="panel">
      <div className="between">
        <h2>{month.toLocaleString('en', { month: 'long', year: 'numeric' })}</h2>
        <div className="row">
          <Icon label="Previous month" icon={ArrowLeft} onClick={() => page(new Date(year, m - 1, 1))} />
          <Icon label="Next month" icon={ArrowRight} onClick={() => page(new Date(year, m + 1, 1))} />
        </div>
      </div>
      <div className="calendar">
        {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => (
          <small key={d}>{d}</small>
        ))}
        {days.map((d, i) => (
          <div key={d} style={!i ? { gridColumnStart: first.getDay() + 1 } : undefined}>
            <button
              aria-label={'Add campaign ' + d}
              className="bare"
              onClick={() => edit('campaign', { dueDate: d })}
            >
              {i + 1}
            </button>
            {data.campaigns
              .filter((c) => c.dueDate === d)
              .map((c) => (
                <button className="event" key={c.id} onClick={() => edit('campaign', c)}>
                  {c.title}
                </button>
              ))}
          </div>
        ))}
      </div>
      <small>Choose a day to plan a campaign. Dates are for planning only.</small>
    </section>
  );
}
function rates(campaigns) {
  const groups = new Map();
  for (const c of campaigns) {
    const key = c.channel || 'Unspecified',
      g = groups.get(key) || { visits: 0, conversions: 0 };
    g.visits += c.visits;
    g.conversions += c.conversions;
    groups.set(key, g);
  }
  return [...groups]
    .map(([channel, g]) => ({ ...g, channel, rate: g.visits ? (100 * g.conversions) / g.visits : null }))
    .sort((a, b) => (b.rate ?? -1) - (a.rate ?? -1));
}
function Policy({ data, save, notify }) {
  const config = data.policy;
  function submit(e) {
    e.preventDefault();
    const f = new FormData(e.target);
    const body = {
      mode: f.get('mode'),
      limit: Number(f.get('limit')),
      threshold: Number(f.get('threshold')),
      allowTasks: f.has('tasks'),
      allowNotes: f.has('notes'),
    };
    if (
      body.mode === 'Advanced Autopilot' &&
      !confirm('Allow the selected local actions automatically when you save an eligible campaign?')
    )
      return;
    save('oru/items/policy', body).catch((e) => notify(e.message));
  }
  return (
    <form className="panel stack" onSubmit={submit}>
      <h2>Growth permissions</h2>
      <label>
        Mode
        <select name="mode" defaultValue={config.mode}>
          <option>Assisted</option>
          <option>Controlled Autopilot</option>
          <option>Advanced Autopilot</option>
        </select>
      </label>
      <p>
        Assisted gives suggestions only. Controlled queues each action for approval. Advanced performs
        only the selected actions. Changing permissions cancels pending growth approvals.
      </p>
      <div className="grid">
        <label>
          Conversion below (%)
          <input
            type="number"
            name="threshold"
            required
            min=".01"
            max="100"
            step=".01"
            defaultValue={config.threshold}
          />
        </label>
        <label>
          Daily limit (UTC)
          <input type="number" required name="limit" min="1" max="20" defaultValue={config.limit} />
        </label>
      </div>
      <label className="row">
        <input type="checkbox" name="tasks" defaultChecked={config.allowTasks} />
        Create a task to test a call to action
      </label>
      <label className="row">
        <input type="checkbox" name="notes" defaultChecked={config.allowNotes} />
        Create a conversion review note
      </label>
      <small>
        Triggered when you save an active campaign with at least one visit and a conversion rate below
        the target. Each selected action can run once per campaign per day. No publishing, messaging, ad
        launches or spending.
      </small>
      <button>Save permissions</button>
    </form>
  );
}
export function Marketing(ctx) {
  const { data, intent } = ctx;
  const [tab, choose] = useState(
    intent.studio === 'growth'
      ? 'Growth Engine'
      : intent.studio === 'marketing'
        ? 'Create content'
        : 'Campaigns',
  );
  const [language, lang] = useState('Match my input'),
    [goal, set] = useState(goals[0]),
    [id, pick] = useState('');
  const report = rates(data.campaigns),
    campaign = data.campaigns.find((c) => c.id === id);
  return (
    <div className="stack">
      <div className="row">
        {['Campaigns', 'Create content', 'Calendar', 'Growth Engine'].map((t) => (
          <button className={tab === t ? 'primary' : ''} key={t} onClick={() => choose(t)}>
            {t}
          </button>
        ))}
      </div>
      {tab === 'Campaigns' && (
        <Collection type="campaign" {...ctx}>
          <p>Track your own authorized metrics and drafts. Channel accounts are disconnected.</p>
        </Collection>
      )}
      {tab === 'Calendar' && <Calendar {...ctx} />}
      {tab === 'Create content' && (
        <Chat studio="marketing" {...ctx}>
          {(preset) => (
            <>
              <div className="grid">
                <label>
                  Content type
                  <select value={goal} onChange={(e) => set(e.target.value)}>
                    {goals.map((g) => (
                      <option key={g}>{g}</option>
                    ))}
                  </select>
                </label>
                <label>
                  Language
                  <select value={language} onChange={(e) => lang(e.target.value)}>
                    {['Match my input', 'Bengali', 'Banglish', 'English'].map((v) => (
                      <option key={v}>{v}</option>
                    ))}
                  </select>
                </label>
              </div>
              <div className="row filters">
                <select aria-label="Campaign" value={id} onChange={(e) => pick(e.target.value)}>
                  <option value="">No campaign selected</option>
                  {data.campaigns.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.title}
                    </option>
                  ))}
                </select>
                <button
                  onClick={() =>
                    preset(
                      [
                        goal,
                        language,
                        campaign &&
                          [
                            campaign.title,
                            campaign.channel,
                            campaign.audience,
                            campaign.description,
                          ].join('\n'),
                        'Brief — ',
                      ]
                        .filter(Boolean)
                        .join('\n'),
                    )
                  }
                >
                  Prepare prompt
                </button>
              </div>
            </>
          )}
        </Chat>
      )}
      {tab === 'Growth Engine' && (
        <>
          <section className="panel">
            <h2>
              <ChartNoAxesCombined />
              Channel performance
            </h2>
            <p>Converted visits divided by visits, using your campaign entries.</p>
            {report.map((g) => (
              <div className="line" key={g.channel}>
                <div className="between">
                  <b>{g.channel}</b>
                  <small>
                    {g.conversions} of {g.visits} ·{' '}
                    {g.rate === null ? 'No visits' : g.rate.toFixed(2) + '%'}
                  </small>
                </div>
                <progress max="100" value={g.rate || 0} />
                {g.rate !== null && g.rate < data.policy.threshold && (
                  <p>
                    Below target. Test a clearer offer and compare conversion against the current page.
                  </p>
                )}
              </div>
            ))}
            {!report.length && <p>Add a campaign with visit counts to compare channels.</p>}
          </section>
          <Chat studio="growth" {...ctx}>
            {(preset) => (
              <button
                onClick={() =>
                  preset(
                    'Write a growth report. Analyze customer behavior, compare channels and audiences, suggest conversion tests and sales opportunities. Separate evidence from hypotheses.\n' +
                      JSON.stringify(
                        {
                          report,
                          campaigns: data.campaigns.map(
                            ({ title, audience, visits, conversions, channel }) => ({
                              title,
                              audience,
                              visits,
                              conversions,
                              channel,
                            }),
                          ),
                          experiments: data.experiments.map(({ title, description }) => ({
                            title,
                            description,
                          })),
                        },
                        null,
                        2,
                      ).slice(0, 19000),
                  )
                }
              >
                Prepare growth report prompt
              </button>
            )}
          </Chat>
          <Collection {...ctx} type="experiment" />
          <Policy {...ctx} />
          <Runs {...ctx} runs={data.runs.filter((r) => r.workflow.startsWith('growth:'))} />
        </>
      )}
    </div>
  );
}
