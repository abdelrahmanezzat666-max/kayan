import { prisma } from "../../config/prisma.js";
export function listCities() {
    return prisma.city.findMany({
        orderBy: { name: "asc" },
        include: {
            _count: {
                select: { properties: true }
            }
        }
    });
}
export function createCity(name) {
    return prisma.city.create({ data: { name } });
}
export function updateCity(id, name) {
    return prisma.city.update({ where: { id }, data: { name } });
}
export function deleteCity(id) {
    return prisma.city.delete({ where: { id } });
}
