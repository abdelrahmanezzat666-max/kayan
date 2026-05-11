import { prisma } from "../../config/prisma.js";
import { HttpError } from "../../lib/http-error.js";
import { hasPermission } from "../../lib/permissions.js";
import { maskPhoneNumber, normalizePhoneNumber } from "../../lib/security.js";
const propertyInclude = {
    city: true,
    assignedEmployee: {
        select: { id: true, name: true, email: true }
    },
    createdBy: {
        select: { id: true, name: true, email: true }
    }
};
function canViewPhone(permissions) {
    return hasPermission(permissions, "view_phone_numbers");
}
function propertyDto(property, permissions) {
    const revealPhone = canViewPhone(permissions);
    return {
        id: property.id,
        operationType: property.operationType,
        city: property.city,
        cityId: property.cityId,
        propertyType: property.propertyType,
        assignedEmployee: property.assignedEmployee,
        assignedUserId: property.assignedUserId,
        phoneNumber: revealPhone ? property.phoneNumber : maskPhoneNumber(property.phoneNumber),
        phoneNumberMasked: maskPhoneNumber(property.phoneNumber),
        canViewFullPhoneNumber: revealPhone,
        description: property.description,
        createdBy: property.createdBy,
        createdAt: property.createdAt,
        updatedAt: property.updatedAt
    };
}
async function findDuplicate(phoneNumber, excludeId) {
    const normalizedPhone = normalizePhoneNumber(phoneNumber);
    return prisma.property.findFirst({
        where: {
            phoneNumber: normalizedPhone,
            id: excludeId ? { not: excludeId } : undefined
        },
        include: propertyInclude
    });
}
export async function listProperties(query, permissions) {
    const where = {
        operationType: query.operationType,
        cityId: query.cityId,
        propertyType: query.propertyType,
        city: query.city
            ? {
                name: {
                    equals: query.city,
                    mode: "insensitive"
                }
            }
            : undefined
    };
    if (query.search) {
        where.OR = [
            { description: { contains: query.search, mode: "insensitive" } },
            { city: { name: { contains: query.search, mode: "insensitive" } } }
        ];
        if (canViewPhone(permissions)) {
            where.OR.push({ phoneNumber: { contains: normalizePhoneNumber(query.search) } });
        }
    }
    const properties = await prisma.property.findMany({
        where,
        include: propertyInclude,
        orderBy: { updatedAt: "desc" }
    });
    return properties.map((property) => propertyDto(property, permissions));
}
export async function checkPhoneNumber(phoneNumber, permissions, excludeId) {
    const existing = await findDuplicate(phoneNumber, excludeId);
    return {
        exists: Boolean(existing),
        property: existing ? propertyDto(existing, permissions) : null
    };
}
export async function createProperty(input, createdById, permissions) {
    const duplicate = await findDuplicate(input.phoneNumber);
    if (duplicate) {
        throw new HttpError(409, "Phone number already exists", {
            property: propertyDto(duplicate, permissions)
        });
    }
    const property = await prisma.property.create({
        data: {
            operationType: input.operationType,
            cityId: input.cityId,
            propertyType: input.propertyType,
            assignedUserId: input.assignedUserId || null,
            phoneNumber: normalizePhoneNumber(input.phoneNumber),
            description: input.description,
            createdById
        },
        include: propertyInclude
    });
    return propertyDto(property, permissions);
}
export async function updateProperty(id, input, permissions) {
    if (input.phoneNumber) {
        const duplicate = await findDuplicate(input.phoneNumber, id);
        if (duplicate) {
            throw new HttpError(409, "Phone number already exists", {
                property: propertyDto(duplicate, permissions)
            });
        }
    }
    const property = await prisma.property.update({
        where: { id },
        data: {
            operationType: input.operationType,
            cityId: input.cityId,
            propertyType: input.propertyType,
            assignedUserId: input.assignedUserId === undefined ? undefined : input.assignedUserId || null,
            phoneNumber: input.phoneNumber ? normalizePhoneNumber(input.phoneNumber) : undefined,
            description: input.description
        },
        include: propertyInclude
    });
    return propertyDto(property, permissions);
}
export async function deleteProperty(id) {
    await prisma.property.delete({ where: { id } });
}
