<script lang="ts">
  import { onMount } from 'svelte';

  type AgentStatus = 'pending' | 'running' | 'passed' | 'failed';
  interface AgentSummary {
    id: string;
    label: string;
    status: AgentStatus;
    changedFiles?: string[];
    results?: { name: string; ok: boolean }[];
  }
  interface Summary {
    status: 'idle' | 'running' | 'passed' | 'failed';
    startedAt?: string;
    finishedAt?: string | null;
    agents: AgentSummary[];
  }
  let summary = $state<Summary | null>(null);
  let unavailable = $state(false);
  let active = true;
  const labels = { idle: 'En attente', pending: 'En attente', running: 'En cours', passed: 'Validé', failed: 'À vérifier' };

  async function refresh() {
    try {
      const response = await fetch('/__agent-status', { cache: 'no-store' });
      if (!response.ok) throw new Error('Rapport indisponible');
      const data = await response.json() as Summary;
      if (!Array.isArray(data.agents) || !['idle', 'running', 'passed', 'failed'].includes(data.status)) {
        throw new Error('Rapport invalide');
      }
      if (active) { summary = data; unavailable = false; }
    } catch {
      if (active) unavailable = true;
    }
  }

  onMount(() => {
    active = true;
    void refresh();
    const timer = setInterval(() => void refresh(), 5000);
    return () => { active = false; clearInterval(timer); };
  });
</script>

<section class="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-4 text-[var(--color-text)]">
  <div class="flex flex-wrap items-center justify-between gap-2">
    <div>
      <h2 class="font-semibold">Orchestrateur local</h2>
      <p class="text-xs text-[var(--color-muted)]">Suivi des vérifications par onglet · développement</p>
    </div>
    {#if summary}
      <strong class="text-sm" style:color={summary.status === 'passed' ? 'var(--color-success)' : summary.status === 'failed' ? 'var(--color-danger)' : 'var(--color-muted)'}>{labels[summary.status]}</strong>
    {/if}
  </div>
  {#if unavailable || !summary || summary.status === 'idle'}
    <p class="mt-2 text-xs text-[var(--color-muted)]">Lancez <code>npm run agents:watch</code> pour démarrer le suivi local.</p>
  {:else}
    <div class="mt-3 flex flex-wrap gap-2">
      {#each summary.agents as agent (agent.id)}
        <span class="rounded-lg bg-[var(--color-card)] px-2 py-1 text-xs">
          {agent.label} · <strong style:color={agent.status === 'passed' ? 'var(--color-success)' : agent.status === 'failed' ? 'var(--color-danger)' : 'var(--color-muted)'}>{labels[agent.status]}</strong>
        </span>
      {/each}
    </div>
    {#if summary.finishedAt}
      <p class="mt-2 text-xs text-[var(--color-muted)]">Dernier contrôle · {new Date(summary.finishedAt).toLocaleString('fr-FR')}</p>
    {/if}
    <details class="mt-3 text-xs">
      <summary class="cursor-pointer">Détail des retours par onglet</summary>
      <div class="mt-2 space-y-2">
        {#each summary.agents as agent (agent.id)}
          <div class="rounded-lg bg-[var(--color-card)] p-2">
            <strong>{agent.label} · {labels[agent.status]}</strong>
            {#each agent.changedFiles ?? [] as file}<div class="text-[var(--color-muted)]">{file}</div>{/each}
            {#each agent.results ?? [] as result}
              {#if !result.ok}<div class="text-[var(--color-warning)]">Échec · {result.name}</div>{/if}
            {/each}
            {#if agent.status === 'failed'}<div class="text-[var(--color-muted)]">Journal · .agent-reports/{agent.id}.log</div>{/if}
          </div>
        {/each}
      </div>
    </details>
  {/if}
</section>
