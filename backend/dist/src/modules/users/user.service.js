import { prisma } from "../../config/prisma.js";
import { env } from "../../config/env.js";
import { HttpError } from "../../lib/http-error.js";
import { createInvitationToken } from "../../lib/security.js";
import { sendInvitationEmail } from "../../lib/mailer.js";
const userInclude = {
    roles: {
        include: {
            role: {
                include: {
                    permissions: {
                        include: { permission: true }
                    }
                }
            }
        }
    }
};
function toUserDto(user) {
    const roles = user.roles.map(({ role }) => ({
        id: role.id,
        name: role.name
    }));
    const permissions = Array.from(new Set(user.roles.flatMap(({ role }) => role.permissions.map(({ permission }) => permission.name))));
    return {
        id: user.id,
        name: user.name,
        email: user.email,
        createdAt: user.createdAt,
        updatedAt: user.updatedAt,
        invitationAccepted: Boolean(user.password),
        roles,
        permissions
    };
}
async function syncUserAccess(tx, userId, access, useDefaultEmployeeRole = false) {
    const roleIds = new Set(access.roleIds ?? []);
    if (access.permissionNames) {
        const customRole = await tx.role.upsert({
            where: { name: `custom:${userId}` },
            update: {},
            create: { name: `custom:${userId}` }
        });
        await tx.rolePermission.deleteMany({ where: { roleId: customRole.id } });
        if (access.permissionNames.length > 0) {
            const permissions = await tx.permission.findMany({
                where: { name: { in: access.permissionNames } }
            });
            if (permissions.length !== new Set(access.permissionNames).size) {
                throw new HttpError(400, "One or more permissions are invalid");
            }
            await tx.rolePermission.createMany({
                data: permissions.map((permission) => ({
                    roleId: customRole.id,
                    permissionId: permission.id
                })),
                skipDuplicates: true
            });
        }
        roleIds.add(customRole.id);
    }
    if (roleIds.size === 0 && useDefaultEmployeeRole) {
        const employeeRole = await tx.role.findUnique({ where: { name: "employee" } });
        if (employeeRole) {
            roleIds.add(employeeRole.id);
        }
    }
    await tx.userRole.deleteMany({ where: { userId } });
    if (roleIds.size > 0) {
        const existingRoles = await tx.role.findMany({ where: { id: { in: Array.from(roleIds) } } });
        if (existingRoles.length !== roleIds.size) {
            throw new HttpError(400, "One or more roles are invalid");
        }
        await tx.userRole.createMany({
            data: Array.from(roleIds).map((roleId) => ({ userId, roleId })),
            skipDuplicates: true
        });
    }
}
export async function listUsers() {
    const users = await prisma.user.findMany({
        include: userInclude,
        orderBy: { createdAt: "desc" }
    });
    return users.map(toUserDto);
}
export async function listAssignees() {
    return prisma.user.findMany({
        select: { id: true, name: true, email: true },
        orderBy: { name: "asc" }
    });
}
export async function createUser(input, actorId) {
    const invitation = createInvitationToken();
    const expiresAt = new Date(Date.now() + env.INVITATION_EXPIRES_HOURS * 60 * 60 * 1000);
    const result = await prisma.$transaction(async (tx) => {
        const user = await tx.user.create({
            data: {
                name: input.name,
                email: input.email
            }
        });
        await syncUserAccess(tx, user.id, {
            roleIds: input.roleIds,
            permissionNames: input.permissionNames
        }, true);
        await tx.invitationToken.create({
            data: {
                tokenHash: invitation.tokenHash,
                userId: user.id,
                expiresAt,
                createdById: actorId
            }
        });
        return tx.user.findUniqueOrThrow({
            where: { id: user.id },
            include: userInclude
        });
    });
    const invitationUrl = `${env.APP_URL}/accept-invitation?token=${invitation.token}`;
    await sendInvitationEmail({ to: result.email, name: result.name, invitationUrl });
    return {
        user: toUserDto(result),
        devInvitationUrl: env.NODE_ENV === "production" ? undefined : invitationUrl
    };
}
export async function updateUser(id, input) {
    const user = await prisma.user.update({
        where: { id },
        data: {
            name: input.name,
            email: input.email
        },
        include: userInclude
    });
    if (input.roleIds || input.permissionNames) {
        await prisma.$transaction(async (tx) => {
            await syncUserAccess(tx, id, {
                roleIds: input.roleIds,
                permissionNames: input.permissionNames
            });
        });
    }
    const updated = await prisma.user.findUniqueOrThrow({ where: { id }, include: userInclude });
    return toUserDto(updated);
}
export async function deleteUser(id, actorId) {
    if (id === actorId) {
        throw new HttpError(400, "You cannot delete your own account");
    }
    await prisma.user.delete({ where: { id } });
}
export async function resendInvitation(id, actorId) {
    const user = await prisma.user.findUnique({ where: { id } });
    if (!user) {
        throw new HttpError(404, "User not found");
    }
    if (user.password) {
        throw new HttpError(400, "User has already accepted an invitation");
    }
    const invitation = createInvitationToken();
    const expiresAt = new Date(Date.now() + env.INVITATION_EXPIRES_HOURS * 60 * 60 * 1000);
    await prisma.invitationToken.create({
        data: {
            tokenHash: invitation.tokenHash,
            userId: id,
            expiresAt,
            createdById: actorId
        }
    });
    const invitationUrl = `${env.APP_URL}/accept-invitation?token=${invitation.token}`;
    await sendInvitationEmail({ to: user.email, name: user.name, invitationUrl });
    return {
        message: "Invitation sent",
        devInvitationUrl: env.NODE_ENV === "production" ? undefined : invitationUrl
    };
}
