import { prisma } from "../../config/prisma.js";
import { HttpError } from "../../lib/http-error.js";
const roleInclude = {
    permissions: {
        include: { permission: true }
    }
};
function roleDto(role) {
    return {
        id: role.id,
        name: role.name,
        permissions: role.permissions?.map(({ permission }) => permission.name) ?? []
    };
}
async function permissionIds(permissionNames) {
    const permissions = await prisma.permission.findMany({ where: { name: { in: permissionNames } } });
    if (permissions.length !== new Set(permissionNames).size) {
        throw new HttpError(400, "One or more permissions are invalid");
    }
    return permissions.map((permission) => permission.id);
}
export async function listPermissionsAndRoles() {
    const [permissions, roles] = await Promise.all([
        prisma.permission.findMany({ orderBy: { name: "asc" } }),
        prisma.role.findMany({ include: roleInclude, orderBy: { name: "asc" } })
    ]);
    return {
        permissions,
        roles: roles.map(roleDto)
    };
}
export async function createRole(name, permissionNames) {
    const ids = await permissionIds(permissionNames);
    const role = await prisma.$transaction(async (tx) => {
        const created = await tx.role.create({ data: { name } });
        if (ids.length > 0) {
            await tx.rolePermission.createMany({
                data: ids.map((permissionId) => ({ roleId: created.id, permissionId })),
                skipDuplicates: true
            });
        }
        return tx.role.findUniqueOrThrow({ where: { id: created.id }, include: roleInclude });
    });
    return roleDto(role);
}
export async function updateRolePermissions(roleId, permissionNames) {
    const role = await prisma.role.findUnique({ where: { id: roleId } });
    if (!role) {
        throw new HttpError(404, "Role not found");
    }
    const ids = await permissionIds(permissionNames);
    const updated = await prisma.$transaction(async (tx) => {
        await tx.rolePermission.deleteMany({ where: { roleId } });
        if (ids.length > 0) {
            await tx.rolePermission.createMany({
                data: ids.map((permissionId) => ({ roleId, permissionId })),
                skipDuplicates: true
            });
        }
        return tx.role.findUniqueOrThrow({ where: { id: roleId }, include: roleInclude });
    });
    return roleDto(updated);
}
export async function deleteRole(roleId) {
    const role = await prisma.role.findUnique({ where: { id: roleId } });
    if (!role) {
        throw new HttpError(404, "Role not found");
    }
    if (["admin", "employee"].includes(role.name)) {
        throw new HttpError(400, "System roles cannot be deleted");
    }
    await prisma.role.delete({ where: { id: roleId } });
}
