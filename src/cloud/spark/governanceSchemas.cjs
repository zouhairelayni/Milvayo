// /src/cloud/spark/governanceSchemas.cjs
'use strict';

// Shared field contracts for the existing PMI editor. Derived local sections
// are calculated from their sources and have no persisted field record.
const table = columns => ({items: true, columns});
const text = {items: false, columns: {text: 6000}};
const list = {items: true, columns: {text: 2000}};
const minorUnits = [0, 10 ** 12];
const influence = ['Low', 'Medium', 'High'];
const impact = ['Scope', 'Schedule', 'Cost', 'Quality'];

const pmFields = {
  businessCase: {
    summary: text, problem: text, objectives: list,
    options: table({name: 2000, description: 2000, cost: minorUnits, benefit: minorUnits,
      verdict: ['Considered', 'Rejected', 'Recommended']}),
    recommendation: text,
    benefits: table({benefit: 2000, measure: 2000, target: 2000, owner: 2000}),
    finance: {items: false, columns: {cost: minorUnits, annualBenefit: minorUnits, years: [0, 100], rate: [0, 10000]}},
    assumptions: list, constraints: list, risks: list, criteria: list, approval: text,
  },
  charter: {
    purpose: text, description: text, objectives: table({objective: 2000, criterion: 2000, approver: 2000}),
    requirements: list, deliverables: list, boundaries: list,
    milestones: table({milestone: 2000, date: 'date'}),
    riskSummary: text, stakeholderSummary: text, assumptions: list, constraints: list,
    approvalReqs: text, exit: text, authority: text, sponsor: text,
  },
  stakeholders: {
    register: table({name: 2000, role: 2000, influence, interest: influence,
      attitude: ['Supportive', 'Neutral', 'Resistant'], strategy: 2000}),
  },
  scope: {description: text, deliverables: list, acceptance: list, exclusions: list, assumptions: list, constraints: list},
  risks: {method: text, roles: text, categories: list, scales: text, appetite: text, reporting: text},
  comms: {plan: table({audience: 2000, info: 2000, method: 2000,
    frequency: ['Daily', 'Weekly', 'Fortnightly', 'Monthly', 'On event'], owner: 2000})},
  changes: {log: table({change: 2000, requester: 2000, impact,
    status: ['Submitted', 'Approved', 'Rejected', 'Deferred'], date: 'date'})},
  lessons: {log: table({category: [...impact, 'Team', 'Process', 'Risk'], what: 2000, advice: 2000}), closure: text},
};

module.exports = {pmFields};
