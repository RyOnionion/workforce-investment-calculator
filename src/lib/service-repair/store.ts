import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { defaultInput, normalizeInput } from "./calc.ts";
import { exampleById } from "./examples.ts";
import type { DirectCostLine, EstimateInput, MaterialLine, OverheadBucketKey } from "./types.ts";

export type SavedJob = {
  id: string;
  name: string;
  note: string;
  savedAt: string;
  originLabel: string | null;
  input: EstimateInput;
};

type Store = {
  jobName: string;
  jobNote: string;
  originLabel: string | null;
  input: EstimateInput;
  saved: SavedJob[];
  patch: (partial: Partial<EstimateInput>) => void;
  setBucket: (key: OverheadBucketKey, value: number) => void;
  addMaterial: () => void;
  updateMaterial: (id: string, partial: Partial<MaterialLine>) => void;
  removeMaterial: (id: string) => void;
  addOther: () => void;
  updateOther: (id: string, partial: Partial<DirectCostLine>) => void;
  removeOther: (id: string) => void;
  setJobName: (name: string) => void;
  setJobNote: (note: string) => void;
  loadExample: (id: string) => void;
  reset: () => void;
  saveJob: () => string;
  deleteJob: (id: string) => void;
  loadJob: (id: string) => void;
};

function uid(): string {
  return crypto.randomUUID();
}

const memoryStorage = {
  getItem: () => null,
  setItem: () => {},
  removeItem: () => {},
};

export const useEstimateStore = create<Store>()(
  persist(
    (set, get) => ({
      jobName: "",
      jobNote: "",
      originLabel: null,
      input: defaultInput(),
      saved: [],
      patch: (partial) => set((state) => ({ input: { ...state.input, ...partial } })),
      setBucket: (key, value) =>
        set((state) => ({
          input: {
            ...state.input,
            overheadBuckets: { ...state.input.overheadBuckets, [key]: value },
          },
        })),
      addMaterial: () =>
        set((state) => ({
          input: {
            ...state.input,
            useDetailedMaterials: true,
            materials: [
              ...state.input.materials,
              {
                id: uid(),
                description: "",
                quantity: 0,
                unit: "",
                unitCost: 0,
                wastePct: 0,
              },
            ],
          },
        })),
      updateMaterial: (id, partial) =>
        set((state) => ({
          input: {
            ...state.input,
            materials: state.input.materials.map((line) =>
              line.id === id ? { ...line, ...partial } : line,
            ),
          },
        })),
      removeMaterial: (id) =>
        set((state) => ({
          input: {
            ...state.input,
            materials: state.input.materials.filter((line) => line.id !== id),
          },
        })),
      addOther: () =>
        set((state) => ({
          input: {
            ...state.input,
            otherDirect: [...state.input.otherDirect, { id: uid(), description: "", amount: 0 }],
          },
        })),
      updateOther: (id, partial) =>
        set((state) => ({
          input: {
            ...state.input,
            otherDirect: state.input.otherDirect.map((line) =>
              line.id === id ? { ...line, ...partial } : line,
            ),
          },
        })),
      removeOther: (id) =>
        set((state) => ({
          input: {
            ...state.input,
            otherDirect: state.input.otherDirect.filter((line) => line.id !== id),
          },
        })),
      setJobName: (jobName) => set({ jobName }),
      setJobNote: (jobNote) => set({ jobNote }),
      loadExample: (id) => {
        const example = exampleById(id);
        if (!example) return;
        set({
          jobName: example.name,
          jobNote: "",
          originLabel: example.name,
          input: structuredClone(example.input),
        });
      },
      reset: () =>
        set({
          jobName: "",
          jobNote: "",
          originLabel: null,
          input: defaultInput(),
        }),
      saveJob: () => {
        const state = get();
        const id = uid();
        const saved: SavedJob = {
          id,
          name: state.jobName.trim() || "Untitled service job",
          note: state.jobNote.trim(),
          savedAt: new Date().toISOString(),
          originLabel: state.originLabel,
          input: structuredClone(state.input),
        };
        set({ saved: [saved, ...state.saved] });
        return id;
      },
      deleteJob: (id) => set((state) => ({ saved: state.saved.filter((job) => job.id !== id) })),
      loadJob: (id) => {
        const job = get().saved.find((item) => item.id === id);
        if (!job) return;
        set({
          jobName: job.name,
          jobNote: job.note,
          originLabel: job.originLabel,
          input: normalizeInput(structuredClone(job.input)),
        });
      },
    }),
    {
      name: "workforce-iq-service-repair",
      version: 2,
      skipHydration: true,
      storage: createJSONStorage(() =>
        typeof window === "undefined" ? memoryStorage : localStorage,
      ),
      migrate: (persisted) => {
        const state = (persisted ?? {}) as {
          jobName?: string;
          jobNote?: string;
          originLabel?: string | null;
          input?: EstimateInput;
          saved?: SavedJob[];
        };
        return {
          jobName: state.jobName ?? "",
          jobNote: state.jobNote ?? "",
          originLabel: state.originLabel ?? null,
          input: normalizeInput(state.input),
          saved: (state.saved ?? []).map((job) => ({
            ...job,
            input: normalizeInput(job.input),
          })),
        };
      },
      partialize: (state) => ({
        jobName: state.jobName,
        jobNote: state.jobNote,
        originLabel: state.originLabel,
        input: state.input,
        saved: state.saved,
      }),
    },
  ),
);
