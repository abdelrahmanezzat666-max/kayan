import path from "node:path";
import dotenv from "dotenv";
import bcrypt from "bcryptjs";
import { PrismaClient } from "@prisma/client";
import { ALL_PERMISSIONS } from "../src/lib/permissions.js";
dotenv.config({ path: path.resolve(process.cwd(), ".env") });
dotenv.config({ path: path.resolve(process.cwd(), "../.env") });
const prisma = new PrismaClient();
const cityNames = ["El Shorouk", "Badr", "Obour", "Madinaty"];
async function main() {
    for (const name of ALL_PERMISSIONS) {
        await prisma.permission.upsert({
            where: { name },
            update: {},
            create: { name }
        });
    }
    const permissions = await prisma.permission.findMany();
    const permissionByName = new Map(permissions.map((permission) => [permission.name, permission.id]));
    const adminRole = await prisma.role.upsert({
        where: { name: "admin" },
        update: {},
        create: { name: "admin" }
    });
    const employeeRole = await prisma.role.upsert({
        where: { name: "employee" },
        update: {},
        create: { name: "employee" }
    });
    await prisma.rolePermission.deleteMany({ where: { roleId: adminRole.id } });
    await prisma.rolePermission.createMany({
        data: ALL_PERMISSIONS.map((name) => ({
            roleId: adminRole.id,
            permissionId: permissionByName.get(name)
        })),
        skipDuplicates: true
    });
    const employeePermissions = ["view_properties", "add_property", "edit_property"];
    await prisma.rolePermission.deleteMany({ where: { roleId: employeeRole.id } });
    await prisma.rolePermission.createMany({
        data: employeePermissions.map((name) => ({
            roleId: employeeRole.id,
            permissionId: permissionByName.get(name)
        })),
        skipDuplicates: true
    });
    for (const name of cityNames) {
        await prisma.city.upsert({
            where: { name },
            update: {},
            create: { name }
        });
    }
    const adminEmail = process.env.ADMIN_EMAIL ?? "admin@alkayan.local";
    const adminPassword = process.env.ADMIN_PASSWORD ?? "ChangeMe123!";
    const adminName = process.env.ADMIN_NAME ?? "Al Kayan Admin";
    const password = await bcrypt.hash(adminPassword, 12);
    const admin = await prisma.user.upsert({
        where: { email: adminEmail },
        update: { name: adminName, password },
        create: { name: adminName, email: adminEmail, password }
    });
    await prisma.userRole.upsert({
        where: { userId_roleId: { userId: admin.id, roleId: adminRole.id } },
        update: {},
        create: { userId: admin.id, roleId: adminRole.id }
    });
    console.log(`Seed complete. Admin: ${adminEmail}`);
}
main()
    .catch((error) => {
    console.error(error);
    process.exit(1);
})
    .finally(async () => {
    await prisma.$disconnect();
});
