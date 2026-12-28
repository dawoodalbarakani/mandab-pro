import { MandabState, UserRole } from "./types";
import { ResolvedActor } from "./auth";

const DEPARTMENT_SCOPED_ROLES = new Set<UserRole>(["department_custodian", "biomedical_staff"]);

/**
 * Minimize the hydrated state returned to authenticated department-scoped users.
 * Privileged/global roles and local demo actors retain the full state.
 */
export function scopeStateForActor(state: MandabState, actor: ResolvedActor): MandabState {
  if (!actor.authenticated || !actor.userId || !DEPARTMENT_SCOPED_ROLES.has(actor.role)) {
    return state;
  }

  const departmentId = actor.departmentId;
  if (!departmentId) {
    return {
      ...state,
      buildings: [],
      floors: [],
      departments: [],
      locations: [],
      locationSupplies: [],
      staff: [],
      users: [],
      assets: [],
      assetDocuments: [],
      maintenanceOrders: [],
      maintenanceParts: [],
      custodyRecords: [],
      supplyLots: [],
      requisitions: [],
      movements: [],
      auditSessions: [],
      annualCampaigns: [],
      auditLogs: [],
      purchaseOrders: [],
      branches: [],
      currencies: [],
      exchangeRates: [],
      countries: [],
      cities: [],
      languages: [],
      timezones: [],
      costCenters: [],
      people: [],
      companies: [],
      accountingBooks: [],
      depreciationPolicies: [],
      assetBookSettings: [],
      depreciationRuns: [],
      chartOfAccounts: [],
      journalEntries: [],
    };
  }

  const assets = state.assets.filter((asset) => asset.departmentId === departmentId);
  const assetIds = new Set(assets.map((asset) => asset.id));
  const locations = state.locations.filter((location) => location.departmentId === departmentId);
  const locationIds = new Set(locations.map((location) => location.id));
  const floorIds = new Set(locations.map((location) => location.floorId));
  const buildingIds = new Set(locations.map((location) => location.buildingId));
  const maintenanceOrders = state.maintenanceOrders.filter((order) => assetIds.has(order.assetId));
  const maintenanceOrderIds = new Set(maintenanceOrders.map((order) => order.id));

  return {
    ...state,
    buildings: state.buildings.filter((building) => buildingIds.has(building.id)),
    floors: state.floors.filter((floor) => floorIds.has(floor.id)),
    departments: state.departments.filter((department) => department.id === departmentId),
    locations,
    locationSupplies: state.locationSupplies.filter((allocation) => locationIds.has(allocation.locationId)),
    staff: state.staff.filter((member) => member.departmentId === departmentId),
    users: state.users.filter((user) => user.id === actor.userId),
    assets,
    assetDocuments: state.assetDocuments.filter((document) => assetIds.has(document.assetId)),
    maintenanceOrders,
    maintenanceParts: state.maintenanceParts.filter((part) => maintenanceOrderIds.has(part.orderId)),
    custodyRecords: state.custodyRecords.filter((record) => record.departmentId === departmentId),
    supplyLots: [],
    requisitions: state.requisitions.filter((requisition) => requisition.departmentId === departmentId),
    movements: state.movements.filter((movement) => movement.departmentId === departmentId),
    auditSessions: state.auditSessions.filter(
      (session) => session.scopeType === "department" && session.scopeId === departmentId
    ),
    annualCampaigns: [],
    auditLogs: [],
    purchaseOrders: [],
    branches: [],
    currencies: [],
    exchangeRates: [],
    countries: [],
    cities: [],
    languages: [],
    timezones: [],
    costCenters: [],
    people: [],
    companies: [],
    accountingBooks: [],
    depreciationPolicies: [],
    assetBookSettings: [],
    depreciationRuns: [],
    chartOfAccounts: [],
    journalEntries: [],
  };
}
