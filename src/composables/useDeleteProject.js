import { ref } from 'vue'
import { useConfirmStore } from '@/stores/confirm'
import { useNotifyStore } from '@/stores/notify'
import { useProjectsStore } from '@/stores/projects'

/**
 * Supprimer un projet après confirmation. deleteProject(p) rend true si le projet a été supprimé.
 * Les règles (cours en cours, saisie ouverte, aucun choix d'étudiant) sont vérifiées par le serveur.
 */
export function useDeleteProject() {
  const confirm = useConfirmStore()
  const notify = useNotifyStore()
  const projects = useProjectsStore()
  const deleting = ref(null)

  async function deleteProject(p) {
    const hints = []
    if (p.proposed) hints.push('Pour seulement le cacher aux étudiants, passez-le plutôt en brouillon.')
    if (p.source_id) hints.push('Le projet d’origine des années précédentes n’est pas touché : vous pourrez le reprendre à nouveau.')
    const ok = await confirm.ask({
      title: 'Supprimer ce projet ?',
      text: [`« ${p.title} » sera supprimé définitivement, avec sa description et ses images.`, ...hints].join('\n\n'),
      confirmText: 'Supprimer',
      color: 'error',
      icon: 'mdi-delete-outline',
    })
    if (!ok) return false
    deleting.value = p.id
    try {
      await projects.remove(p.id)
      notify.success('Le projet est supprimé.', `« ${p.title} »`)
      return true
    } catch (error) {
      notify.error(error, 'Le projet n’a pas été supprimé')
      return false
    } finally {
      deleting.value = null
    }
  }

  return { deleting, deleteProject }
}
