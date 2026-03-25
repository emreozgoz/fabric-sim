import { GoalChecker } from '../goals/GoalChecker.js';
import { LevelGoal } from '../goals/GoalTypes.js';

export interface ProgressionQuest {
    id: string;
    description: string;
    goal: LevelGoal;
    unlocks: string[]; // Machine IDs unlocked when completed
}

export class ProgressionManager {
    private currentQuestIndex: number = 0;

    // Starting machines available from the moment the game launches
    private unlockedMachines: Set<string> = new Set(['extractor', 'conveyor']);

    private quests: ProgressionQuest[] = [
        {
            id: 'quest_1',
            description: 'Üretime Başla: HUB cihazına 20 adet Kırmızı Daire taşı.',
            goal: { type: 'deliver', sinkId: 'hub_main', color: 'RED', shape: 'CIRCLE', quantity: 20 },
            unlocks: ['cutter']
        },
        {
            id: 'quest_2',
            description: 'Şekillendirme: Kesici (Cutter) kullanarak 50 adet Yarım Şekil üret.',
            goal: { type: 'deliver', sinkId: 'hub_main', color: null, shape: 'SQUARE', quantity: 50 }, // Using SQUARE as a placeholder for processed shape
            unlocks: ['rotator']
        },
        {
            id: 'quest_3',
            description: 'Rotasyon: Döndürücü (Rotator) ile farklı açılarda 100 eşya üret.',
            goal: { type: 'deliver', sinkId: 'hub_main', color: null, shape: 'TRIANGLE', quantity: 100 },
            unlocks: ['mixer']
        },
        {
            id: 'quest_4',
            description: 'Renklendirme: Karıştırıcı (Mixer) kullanarak 150 Mavi veya Yeşil eşya üret.',
            goal: { type: 'deliver', sinkId: 'hub_main', color: 'BLUE', shape: null, quantity: 150 },
            unlocks: ['splitter', 'logic-gateway']
        }
    ];

    constructor() { }

    /** Re-evaluates unlocked machines based on current progress */
    recalculateUnlocks(): void {
        this.unlockedMachines = new Set(['extractor', 'conveyor']);
        for (let i = 0; i < this.currentQuestIndex; i++) {
            const completedQuest = this.quests[i];
            completedQuest.unlocks.forEach(m => this.unlockedMachines.add(m));
        }
    }

    /** Returns the currently active quest, or null if all quests are finished. */
    getCurrentQuest(): ProgressionQuest | null {
        if (this.currentQuestIndex >= this.quests.length) return null;
        return this.quests[this.currentQuestIndex];
    }

    /** Returns the set of currently unlocked machines for the palette */
    getUnlockedMachines(): Set<string> {
        return this.unlockedMachines;
    }

    /** Attempt to advance the quest line if the GoalChecker verifies the goal is met. */
    checkProgress(checker: GoalChecker): boolean {
        const quest = this.getCurrentQuest();
        if (!quest) return false;

        // Force GoalChecker to evaluate just our specific quest structure
        // Usually, GoalChecker holds an array of goals. In this mode, we inject it directly.
        const statuses = checker.evaluate();

        // We assume the ProgressionManager injects exactly ONE goal into the checker corresponding to the quest
        if (statuses.length > 0 && statuses[0].completed) {
            this.currentQuestIndex++;
            this.recalculateUnlocks();
            return true; // Leveled up!
        }

        return false;
    }

    getCurrentQuestIndex(): number {
        return this.currentQuestIndex;
    }
}
