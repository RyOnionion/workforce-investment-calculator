import { defaultInput, emptyBuckets } from "./calc.ts";
import type { EstimateInput } from "./types.ts";

export type ExampleJob = {
  id: string;
  name: string;
  summary: string;
  input: EstimateInput;
};

function job(partial: Partial<EstimateInput>): EstimateInput {
  const base = defaultInput();
  return {
    ...base,
    ...partial,
    overheadBuckets: { ...emptyBuckets(), ...partial.overheadBuckets },
    materials: partial.materials ?? [],
    otherDirect: partial.otherDirect ?? [],
  };
}

/** Illustrative worksheets for learning the model. Not verified GRG costs. */
export const EXAMPLES: ExampleJob[] = [
  {
    id: "single-tech",
    name: "Single technician, short repair",
    summary: "One tech, two hours, a small material buy.",
    input: job({
      technicians: 1,
      hoursPerTechnician: 2,
      materialLumpSum: 40,
    }),
  },
  {
    id: "two-tech",
    name: "Two-technician service call",
    summary: "Half hour of travel each, four hours of work.",
    input: job({
      technicians: 2,
      hoursPerTechnician: 4,
      travelHoursPerTechnician: 0.5,
      materialLumpSum: 180,
    }),
  },
  {
    id: "four-tech",
    name: "Four-technician multiday repair",
    summary: "Two days, travel, mobilization, itemized material, mixed overhead.",
    input: job({
      technicians: 4,
      hoursPerTechnician: 16,
      travelHoursPerTechnician: 1,
      mobilizationHoursPerTechnician: 0.5,
      useDetailedMaterials: true,
      materials: [
        {
          id: "tpo",
          description: "TPO patch membrane",
          quantity: 2,
          unit: "rolls",
          unitCost: 185,
          wastePct: 10,
        },
        {
          id: "sealant",
          description: "Sealant",
          quantity: 6,
          unit: "tubes",
          unitCost: 12,
          wastePct: 0,
        },
      ],
      freight: 45,
      consumables: 25,
      otherDirect: [{ id: "dump", description: "Disposal fee", amount: 80 }],
      overheadMode: "both",
      overheadPercent: 10,
      useDetailedOverhead: true,
      overheadBuckets: { ...emptyBuckets(), vehicle: 60, fuel: 40 },
      projectSquares: 12,
    }),
  },
  {
    id: "labor-heavy",
    name: "Labor-intensive repair",
    summary: "Three technicians, ten hours, little material.",
    input: job({
      technicians: 3,
      hoursPerTechnician: 10,
      materialLumpSum: 75,
    }),
  },
  {
    id: "material-heavy",
    name: "Material-intensive repair",
    summary: "Short crew time, membrane and adhesive at purchase cost.",
    input: job({
      technicians: 1,
      hoursPerTechnician: 3,
      useDetailedMaterials: true,
      materials: [
        {
          id: "membrane",
          description: "Membrane",
          quantity: 1,
          unit: "roll",
          unitCost: 800,
          wastePct: 5,
        },
        {
          id: "adhesive",
          description: "Adhesive",
          quantity: 1,
          unit: "pail",
          unitCost: 220,
          wastePct: 0,
        },
      ],
      freight: 60,
    }),
  },
  {
    id: "return-trip",
    name: "Return trip",
    summary: "Travel, mobilization, and extra hours for a second visit.",
    input: job({
      technicians: 2,
      hoursPerTechnician: 3,
      travelHoursPerTechnician: 1,
      mobilizationHoursPerTechnician: 1,
      additionalLaborHours: 2,
      materialLumpSum: 90,
    }),
  },
  {
    id: "zero-material",
    name: "Zero material cost",
    summary: "Labor and overhead only. Material share stays at zero.",
    input: job({
      technicians: 1,
      hoursPerTechnician: 4,
      materialLumpSum: 0,
    }),
  },
  {
    id: "zero-squares",
    name: "No square footage",
    summary: "Priced from hours and materials. Squares are left blank.",
    input: job({
      technicians: 2,
      hoursPerTechnician: 3,
      materialLumpSum: 120,
      projectSquares: 0,
    }),
  },
  {
    id: "below-cost",
    name: "Proposed price below cost",
    summary: "A customer number that does not cover the job.",
    input: job({
      technicians: 1,
      hoursPerTechnician: 4,
      materialLumpSum: 0,
      proposedPrice: 200,
      pricingMode: "reverse",
    }),
  },
  {
    id: "overrun",
    name: "Estimated vs actual overrun",
    summary: "Same short repair, with completed-job costs above the estimate.",
    input: job({
      technicians: 1,
      hoursPerTechnician: 2,
      materialLumpSum: 40,
      actualLaborHours: 3,
      actualLaborCost: 210,
      actualMaterialCost: 55,
      actualOtherDirect: 0,
      actualOverhead: 30,
      actualRevenue: 374,
    }),
  },
];

export function exampleById(id: string): ExampleJob | undefined {
  return EXAMPLES.find((example) => example.id === id);
}
