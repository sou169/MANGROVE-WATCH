import React from "react";
import { MangroveArea } from "@/entities/MangroveArea";

// Function to calculate distance between two points in kilometers
const calculateDistance = (lat1, lng1, lat2, lng2) => {
    const R = 6371; // Earth's radius in kilometers
    const dLat = (lat2 - lat1) * Math.PI / 180;
    const dLng = (lng2 - lng1) * Math.PI / 180;
    const a = 
        Math.sin(dLat/2) * Math.sin(dLat/2) +
        Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) * 
        Math.sin(dLng/2) * Math.sin(dLng/2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));
    return R * c;
};

// Check if location is within any mangrove protected area
export const isInMangroveArea = async (latitude, longitude) => {
    try {
        const mangroveAreas = await MangroveArea.list();
        
        for (const area of mangroveAreas) {
            const distance = calculateDistance(
                latitude, longitude,
                area.center_lat, area.center_lng
            );
            
            if (distance <= area.radius_km) {
                return { valid: true, area: area };
            }
        }
        
        return { valid: false, area: null };
    } catch (error) {
        console.error("Error checking mangrove areas:", error);
        return { valid: true, area: null }; // Allow reporting if validation fails
    }
};

// Find nearest mangrove area
export const findNearestMangroveArea = async (latitude, longitude) => {
    try {
        const mangroveAreas = await MangroveArea.list();
        let nearest = null;
        let minDistance = Infinity;
        
        for (const area of mangroveAreas) {
            const distance = calculateDistance(
                latitude, longitude,
                area.center_lat, area.center_lng
            );
            
            if (distance < minDistance) {
                minDistance = distance;
                nearest = { ...area, distance };
            }
        }
        
        return nearest;
    } catch (error) {
        console.error("Error finding nearest mangrove area:", error);
        return null;
    }
};

export default function LocationValidator({ latitude, longitude, onValidation }) {
    React.useEffect(() => {
        if (latitude && longitude) {
            isInMangroveArea(latitude, longitude).then(onValidation);
        }
    }, [latitude, longitude, onValidation]);

    return null;
}