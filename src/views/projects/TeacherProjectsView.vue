<template>
  <div class="page">
    <header class="page-header">
      <div>
        <h1>Mes projets</h1>
        <div class="subtitle">Vos projets de toutes les années, avec les étudiants qui y sont affectés.</div>
      </div>
      <div class="d-flex align-center flex-wrap ga-2">
        <v-btn-toggle
          v-if="yearChoices.length > 1"
          v-model="yearFilter"
          mandatory
          density="compact"
          variant="outlined"
          divided
          aria-label="Année du cours"
          data-testid="year-filter"
        >
          <v-btn v-for="y in yearChoices" :key="y" :value="y">{{ y }}</v-btn>
          <v-btn value="all">Toutes</v-btn>
        </v-btn-toggle>
        <v-btn v-if="session.canEditProjects && projects.owned.length" color="primary" variant="flat" prepend-icon="mdi-plus" to="/new-project">
          Nouveau projet
        </v-btn>
      </div>
    </header>

    <!-- Année en cours : combien de projets les étudiants verront -->
    <div v-if="currentItems.length && showsCurrent" class="propose-summary text-body-2 mb-4" aria-live="polite">
      <v-icon icon="mdi-eye-outline" size="18" class="muted" />
      <span>
        <strong>{{ plural(proposedCount, 'projet proposé', 'projets proposés') }}</strong> aux étudiants
        <template v-if="draftCount"> · {{ plural(draftCount, 'brouillon') }} visible{{ draftCount > 1 ? 's' : '' }} seulement par vous</template>
      </span>
    </div>

    <div v-if="loading && !projects.owned.length" class="d-flex flex-column ga-3">
      <div v-for="n in 3" :key="n" class="surface-card pa-2"><v-skeleton-loader type="list-item-three-line" class="bg-transparent" /></div>
    </div>

    <EmptyState
      v-else-if="!projects.owned.length"
      class="surface-card"
      icon="mdi-folder-plus-outline"
      title="Vous n'avez pas encore proposé de projet"
      :text="session.canEditProjects ? 'Décrivez votre projet : titre, résumé court, domaines et description détaillée.' : 'La saisie des projets est fermée pour le moment.'"
    >
      <template v-if="session.canEditProjects" #actions>
        <v-btn color="primary" variant="flat" prepend-icon="mdi-plus" to="/new-project">Nouveau projet</v-btn>
      </template>
    </EmptyState>

    <EmptyState
      v-if="projects.owned.length && !groups.length"
      class="surface-card"
      icon="mdi-folder-outline"
      :title="`Aucun projet pour le cours ${yearFilter}`"
      :text="yearFilter === session.currentYear && session.canEditProjects ? 'Créez un projet, ou reprenez un projet d\'une année précédente.' : 'Choisissez une autre année.'"
    >
      <template v-if="yearFilter === session.currentYear && session.canEditProjects" #actions>
        <v-btn color="primary" variant="flat" prepend-icon="mdi-plus" to="/new-project">Nouveau projet</v-btn>
        <v-btn variant="outlined" @click="yearFilter = 'all'">Voir toutes les années</v-btn>
      </template>
    </EmptyState>

    <section v-for="group in groups" :key="group.year" class="mb-8">
      <div class="year-head">
        <h2>Cours {{ group.year }}</h2>
        <span v-if="group.year === session.currentYear" class="tag tag--ok">en cours</span>
        <span v-else class="tag">archive · lecture seule</span>
        <span class="muted text-body-2">{{ plural(group.items.length, 'projet') }}</span>
      </div>
      <div class="d-flex flex-column ga-3">
        <article v-for="p in group.items" :key="p.id" class="mine-card surface-card" data-testid="owned-project">
          <div class="mine-main min-w-0">
            <h3 class="mine-title">
              {{ p.title }}
              <span v-if="!p.proposed" class="tag tag--draft ml-1 align-middle"><v-icon icon="mdi-eye-off-outline" size="14" />Brouillon</span>
            </h3>
            <p class="mine-short">{{ p.short_description }}</p>
            <DomainBadges :domains="p.domains" mode="chips" />
          </div>
          <div class="mine-side">
            <div class="text-caption font-weight-bold muted mb-1">Étudiants affectés</div>
            <ul v-if="p.assigned_users.length" class="students">
              <li v-for="u in p.assigned_users" :key="u.id">
                <span class="font-weight-medium">{{ u.firstname }} {{ u.lastname }}</span>
                <span v-if="u.orientation" class="ori">{{ u.orientation.acronym }}</span>
                <a v-if="u.email" :href="`mailto:${u.email}`" class="mail muted text-caption d-block text-truncate">{{ u.email }}</a>
              </li>
            </ul>
            <div v-else class="text-body-2 muted">Aucun pour le moment</div>
          </div>
          <div class="mine-actions">
            <v-switch
              v-if="p.year === session.currentYear"
              :model-value="p.proposed"
              :loading="proposing === p.id"
              :disabled="!session.canEditProjects || proposing === p.id"
              :label="p.proposed ? 'Proposé aux étudiants' : 'Brouillon'"
              :aria-label="`Proposer « ${p.title} » aux étudiants`"
              color="primary"
              density="compact"
              hide-details
              inset
              class="propose-switch"
              data-testid="propose-switch"
              @update:model-value="(v) => setProposed(p, v)"
            />
            <v-spacer />
            <v-btn
              v-if="session.canDeleteProject(p)"
              variant="text"
              color="error"
              prepend-icon="mdi-delete-outline"
              :loading="deleting === p.id"
              :disabled="deleting === p.id"
              data-testid="delete-project"
              @click="deleteProject(p)"
            >
              Supprimer
            </v-btn>
            <v-btn variant="text" prepend-icon="mdi-eye-outline" @click="openProject(ordered, p)">Voir</v-btn>
            <v-btn variant="text" prepend-icon="mdi-file-pdf-box" :loading="exporting === p.id" @click="exportPdf(p)">PDF</v-btn>
            <v-btn
              v-if="p.year === session.currentYear && session.canEditProjects"
              variant="outlined"
              prepend-icon="mdi-pencil-outline"
              :to="`/edit-project/${p.id}`"
            >
              Modifier
            </v-btn>
            <template v-if="p.year !== session.currentYear && session.canEditProjects">
              <v-btn
                v-if="copyOf(p)"
                variant="text"
                prepend-icon="mdi-check"
                :to="`/edit-project/${copyOf(p).id}`"
                data-testid="already-duplicated"
              >
                Déjà repris pour {{ session.currentYear }}
              </v-btn>
              <v-btn
                v-else
                variant="outlined"
                prepend-icon="mdi-content-copy"
                :loading="duplicating === p.id"
                @click="duplicate(p)"
              >
                Reprendre pour {{ session.currentYear }}
              </v-btn>
            </template>
          </div>
        </article>
      </div>
    </section>
  </div>
</template>

<script setup>
import { computed, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import EmptyState from '@/components/common/EmptyState.vue'
import DomainBadges from '@/components/projects/DomainBadges.vue'
import { useDeleteProject } from '@/composables/useDeleteProject'
import { useOpenProject } from '@/composables/useOpenProject'
import { useNotifyStore } from '@/stores/notify'
import { useProjectsStore } from '@/stores/projects'
import { useSessionStore } from '@/stores/session'
import { plural } from '@/utils/text'

const session = useSessionStore()
const projects = useProjectsStore()
const notify = useNotifyStore()
const router = useRouter()
const route = useRoute()

const loading = ref(false)
const exporting = ref(null)
const duplicating = ref(null)
const proposing = ref(null)
const { deleting, deleteProject } = useDeleteProject()

// Filtre d'année en haut (?year=2026 ou ?year=all) ; par défaut l'année en cours.
const yearChoices = computed(() => {
  const ys = new Set(projects.owned.map((p) => p.year || session.currentYear))
  if (session.currentYear) ys.add(session.currentYear)
  return [...ys].sort((a, b) => b - a)
})
const yearFilter = ref(route.query.year === 'all' ? 'all' : Number(route.query.year) || session.currentYear)
watch(yearFilter, (y) => router.replace({ query: y === session.currentYear ? {} : { year: String(y) } }))
const showsCurrent = computed(() => yearFilter.value === 'all' || yearFilter.value === session.currentYear)
const currentItems = computed(() => projects.owned.filter((p) => (p.year || session.currentYear) === session.currentYear))
const proposedCount = computed(() => currentItems.value.filter((p) => p.proposed).length)
const draftCount = computed(() => currentItems.value.length - proposedCount.value)

const openProject = useOpenProject('Mes projets')
// Copie de l'année en cours déjà faite à partir de ce projet (source_id).
function copyOf(p) {
  return projects.owned.find((x) => x.source_id === p.id && x.year === session.currentYear) || null
}
const groups = computed(() => {
  const byYear = new Map()
  for (const p of projects.owned) {
    const y = p.year || session.currentYear
    if (!byYear.has(y)) byYear.set(y, [])
    byYear.get(y).push(p)
  }
  return [...byYear.entries()]
    .filter(([year]) => yearFilter.value === 'all' || year === yearFilter.value)
    .sort((a, b) => b[0] - a[0])
    .map(([year, items]) => ({ year, items }))
})
// Ordre affiché (années puis projets) : Précédent / Suivant sur la page du projet.
const ordered = computed(() => groups.value.flatMap((g) => g.items))

onMounted(async () => {
  loading.value = true
  try {
    await projects.fetchOwned()
  } catch (error) {
    notify.error(error, 'Chargement impossible')
  } finally {
    loading.value = false
  }
})

async function exportPdf(p) {
  exporting.value = p.id
  try {
    await projects.exportPdf(p)
  } catch (error) {
    notify.error(error, 'Export PDF impossible')
  } finally {
    exporting.value = null
  }
}

async function setProposed(p, value) {
  proposing.value = p.id
  try {
    await projects.setProposed(p.id, !!value)
    notify.success(value ? `« ${p.title} » est proposé aux étudiants.` : `« ${p.title} » est un brouillon : les étudiants ne le voient plus.`)
  } catch (error) {
    notify.error(error, 'La visibilité n’a pas été modifiée')
  } finally {
    proposing.value = null
  }
}

async function duplicate(p) {
  duplicating.value = p.id
  try {
    const copy = await projects.duplicate(p.id)
    notify.success(`« ${copy.title} » a été ajouté au cours ${copy.year}. Vous pouvez le modifier.`, 'Projet repris')
    router.push(`/edit-project/${copy.id}`)
  } catch (error) {
    const copyId = error.status === 409 && error.response.data && error.response.data.project_id
    if (copyId) {
      notify.info(error.userMessage)
      await projects.fetchOwned().catch(() => {})
      router.push(`/edit-project/${copyId}`)
    } else {
      notify.error(error, 'Impossible de reprendre le projet')
    }
  } finally {
    duplicating.value = null
  }
}
</script>

<style scoped>
.year-head { display: flex; align-items: center; gap: 10px; margin-bottom: 12px; }
.year-head h2 { font-size: 1.1rem; font-weight: 700; margin: 0; }
.mine-card { display: grid; grid-template-columns: minmax(0, 1fr) 260px; grid-template-areas: 'main side' 'actions actions'; gap: 12px 24px; padding: 18px 20px 12px; }
.mine-main { grid-area: main; }
.mine-side { grid-area: side; }
.mine-actions { grid-area: actions; display: flex; flex-wrap: wrap; align-items: center; justify-content: flex-end; gap: 6px; border-top: 1px solid rgba(var(--v-border-color), var(--v-border-opacity)); padding-top: 10px; }
.mine-title { font-size: 1.05rem; font-weight: 650; margin: 0 0 4px; }
.mine-short { margin: 0 0 12px; color: rgba(var(--v-theme-on-surface), 0.82); }
.students { list-style: none; padding: 0; margin: 0; display: flex; flex-direction: column; gap: 6px; font-size: 0.9rem; }
.mail { text-decoration: none; }
.mail:hover { text-decoration: underline; }
.ori { margin-left: 6px; font-size: 0.72rem; font-weight: 600; padding: 1px 7px; border-radius: 999px; background: var(--neutral-chip-bg); color: var(--neutral-chip-fg); }
.propose-summary { display: flex; align-items: center; gap: 8px; }
.propose-switch { flex: none; }
@media (max-width: 760px) {
  .mine-card { grid-template-columns: 1fr; grid-template-areas: 'main' 'side' 'actions'; }
}
</style>
