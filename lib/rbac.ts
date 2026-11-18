export type UserRole = "midshipman" | "faculty" | "admin";

export interface UserPermissions {
  canViewBrigadeAnalytics: boolean;
  canSyncClassroom: boolean;
  canManageCourseSyllabus: boolean;
  canOverrideGrades: boolean;
}

export function getUserPermissions(role: UserRole): UserPermissions {
  switch (role) {
    case "admin":
      return {
        canViewBrigadeAnalytics: true,
        canSyncClassroom: true,
        canManageCourseSyllabus: true,
        canOverrideGrades: true,
      };
    case "faculty":
      return {
        canViewBrigadeAnalytics: false,
        canSyncClassroom: true,
        canManageCourseSyllabus: true,
        canOverrideGrades: true,
      };
    case "midshipman":
    default:
      return {
        canViewBrigadeAnalytics: false,
        canSyncClassroom: true,
        canManageCourseSyllabus: true,
        canOverrideGrades: false,
      };
  }
}