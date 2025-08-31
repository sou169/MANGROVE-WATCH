import React, { useState, useEffect, useCallback } from "react";
import { Report } from "@/entities/Report";
import { User } from "@/entities/User";
import { Notification } from "@/entities/Notification";
import { UploadFile } from "@/integrations/Core";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { 
    Camera, 
    MapPin, 
    Upload, 
    CheckCircle, 
    AlertTriangle,
    Loader2,
    TreePine,
    Shield,
    X,
    Brain
} from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";

import PhotoCapture from "../components/PhotoCapture";
import LocationCapture from "../components/LocationCapture";
import SuccessMessage from "../components/SuccessMessage";
import { isInMangroveArea, findNearestMangroveArea } from "../Components/LocationValidator.js";
import { createNotification } from "../components/NotificationSystem";
import { verifyIncidentWithAI } from "../Components/AIVerificationSystem.js/index.js";

const incidentTypes = [
    { value: "illegal_cutting", label: "Illegal Tree Cutting", icon: "🪓", description: "Unauthorized cutting of mangrove trees" },
    { value: "waste_dumping", label: "Waste Dumping", icon: "🗑️", description: "Illegal disposal of waste materials" },
    { value: "water_pollution", label: "Water Pollution", icon: "🛢️", description: "Chemical or oil pollution in water" },
    { value: "coastal_erosion", label: "Coastal Erosion", icon: "🌊", description: "Severe erosion threatening mangroves" },
    { value: "illegal_construction", label: "Illegal Construction", icon: "🏗️", description: "Unauthorized building in protected areas" },
    { value: "other", label: "Other Environmental Threat", icon: "⚠️", description: "Other threats to mangrove ecosystem" }
];

export default function ReportIncident() {
    const [formData, setFormData] = useState({
        photo_url: "",
        latitude: null,
        longitude: null,
        incident_type: "",
        description: "",
        location_name: "",
        severity: "medium"
    });
    
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [isVerifying, setIsVerifying] = useState(false);
    const [success, setSuccess] = useState(false);
    const [error, setError] = useState("");
    const [user, setUser] = useState(null);
    const [locationValidation, setLocationValidation] = useState(null);
    const [nearestArea, setNearestArea] = useState(null);
    const [aiVerification, setAiVerification] = useState(null);

    const loadUser = useCallback(async () => {
        try {
            const currentUser = await User.me();
            setUser(currentUser);
        } catch (error) {
            setError("Please log in to submit reports");
        }
    }, []);

    const validateLocation = useCallback(async () => {
        if (formData.latitude && formData.longitude) {
            const validation = await isInMangroveArea(formData.latitude, formData.longitude);
            setLocationValidation(validation);
            
            if (!validation.valid) {
                const nearest = await findNearestMangroveArea(formData.latitude, formData.longitude);
                setNearestArea(nearest);
            }
        }
    }, [formData.latitude, formData.longitude]);

    useEffect(() => {
        loadUser();
    }, [loadUser]);

    useEffect(() => {
        validateLocation();
    }, [validateLocation]);

    const handlePhotoCapture = async (file) => {
        try {
            const { file_url } = await UploadFile({ file });
            setFormData(prev => ({ ...prev, photo_url: file_url }));
        } catch (error) {
            setError("Failed to upload photo. Please try again.");
        }
    };

    const handleLocationCapture = (location) => {
        setFormData(prev => ({
            ...prev,
            latitude: location.latitude,
            longitude: location.longitude,
            location_name: location.address || `${location.latitude.toFixed(4)}, ${location.longitude.toFixed(4)}`
        }));
    };

    const notifyNearbyUsers = async (report) => {
        try {
            const allUsers = await User.list();
            for (const nearbyUser of allUsers) {
                if (nearbyUser.email !== user.email) {
                    await createNotification(
                        nearbyUser.email,
                        `New incident reported near your area: ${report.incident_type.replace(/_/g, ' ')} at ${report.location_name}`,
                        'incident_nearby',
                        {
                            report_id: report.id,
                            latitude: report.latitude,
                            longitude: report.longitude
                        }
                    );
                }
            }
        } catch (error) {
            console.error("Error notifying nearby users:", error);
        }
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        
        if (!formData.photo_url) {
            setError("Please capture a photo of the incident");
            return;
        }
        
        if (!formData.latitude || !formData.longitude) {
            setError("Please capture your GPS location");
            return;
        }

        if (locationValidation && !locationValidation.valid) {
            setError("You can only report incidents from within mangrove protected areas. Please move closer to a mangrove forest.");
            return;
        }

        if (!formData.incident_type || !formData.description) {
            setError("Please fill in all required fields");
            return;
        }

        setIsSubmitting(true);
        setIsVerifying(true);
        setError("");

        try {
            // AI Verification Step
            const aiResult = await verifyIncidentWithAI(
                formData.photo_url,
                formData.latitude,
                formData.longitude,
                formData.incident_type,
                formData.description
            );
            
            setAiVerification(aiResult.verification);
            setIsVerifying(false);

            // Create report with AI verification data
            const reportData = {
                ...formData,
                ai_verification: aiResult.verification,
                status: aiResult.verification.credibility_score > 70 ? "verified" : "pending"
            };

            const newReport = await Report.create(reportData);
            
            // Update user stats
            if (user) {
                await User.updateMyUserData({
                    reports_submitted: (user.reports_submitted || 0) + 1
                });
            }

            // Notify nearby users
            await notifyNearbyUsers(newReport);

            setSuccess(true);
            setFormData({
                photo_url: "",
                latitude: null,
                longitude: null,
                incident_type: "",
                description: "",
                location_name: "",
                severity: "medium"
            });
            setLocationValidation(null);
            setNearestArea(null);
            setAiVerification(null);

        } catch (error) {
            setError("Failed to submit report. Please try again.");
        }
        
        setIsSubmitting(false);
    };

    if (success) {
        return <SuccessMessage onContinue={() => setSuccess(false)} />;
    }

    return (
        <div className="min-h-screen bg-gradient-to-br from-teal-50 via-blue-50 to-emerald-50 p-4 md:p-8">
            <div className="max-w-2xl mx-auto">
                <motion.div
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="text-center mb-8"
                >
                    <div className="w-20 h-20 mx-auto mb-4 bg-gradient-to-r from-teal-500 to-blue-500 rounded-full flex items-center justify-center">
                        <TreePine className="w-10 h-10 text-white" />
                    </div>
                    <h1 className="text-3xl font-bold text-gray-900 mb-2">Report Environmental Threat</h1>
                    <p className="text-gray-600">Help protect our mangrove forests by reporting incidents</p>
                </motion.div>

                {error && (
                    <Alert variant="destructive" className="mb-6">
                        <AlertTriangle className="h-4 w-4" />
                        <AlertDescription>{error}</AlertDescription>
                    </Alert>
                )}

                {locationValidation && !locationValidation.valid && nearestArea && (
                    <Alert className="mb-6 border-orange-200 bg-orange-50">
                        <Shield className="h-4 w-4 text-orange-600" />
                        <AlertDescription className="text-orange-800">
                            <div className="flex items-center justify-between">
                                <div>
                                    <p className="font-medium">Not in protected area</p>
                                    <p className="text-sm">Nearest mangrove area: {nearestArea.name} ({nearestArea.distance?.toFixed(1)}km away)</p>
                                </div>
                                <Button 
                                    variant="outline" 
                                    size="sm"
                                    onClick={() => setLocationValidation(null)}
                                >
                                    <X className="w-4 h-4" />
                                </Button>
                            </div>
                        </AlertDescription>
                    </Alert>
                )}

                {locationValidation && locationValidation.valid && (
                    <Alert className="mb-6 border-green-200 bg-green-50">
                        <CheckCircle className="h-4 w-4 text-green-600" />
                        <AlertDescription className="text-green-800">
                            <p className="font-medium">✓ Location verified within {locationValidation.area?.name || 'mangrove protected area'}</p>
                        </AlertDescription>
                    </Alert>
                )}

                {isVerifying && (
                    <Alert className="mb-6 border-blue-200 bg-blue-50">
                        <Brain className="h-4 w-4 text-blue-600 animate-pulse" />
                        <AlertDescription className="text-blue-800">
                            <p className="font-medium">AI is verifying your report...</p>
                            <p className="text-sm">Analyzing photo and location data</p>
                        </AlertDescription>
                    </Alert>
                )}

                {aiVerification && (
                    <Alert className={`mb-6 ${aiVerification.credibility_score > 70 ? 'border-green-200 bg-green-50' : 'border-yellow-200 bg-yellow-50'}`}>
                        <Brain className="h-4 w-4" />
                        <AlertDescription>
                            <p className="font-medium">AI Verification Complete</p>
                            <p className="text-sm">Credibility Score: {aiVerification.credibility_score}/100</p>
                            <p className="text-sm">{aiVerification.verification_notes}</p>
                        </AlertDescription>
                    </Alert>
                )}

                <Card className="shadow-2xl border-0 overflow-hidden">
                    <div className="h-2 bg-gradient-to-r from-teal-500 via-blue-500 to-emerald-500" />
                    <CardHeader className="bg-white/80 backdrop-blur-sm">
                        <CardTitle className="flex items-center gap-2">
                            <Camera className="w-5 h-5 text-teal-600" />
                            Document the Incident
                        </CardTitle>
                    </CardHeader>
                    <CardContent className="p-6 bg-white">
                        <form onSubmit={handleSubmit} className="space-y-6">
                            <PhotoCapture 
                                onPhotoCapture={handlePhotoCapture}
                                currentPhoto={formData.photo_url}
                            />

                            <LocationCapture 
                                onLocationCapture={handleLocationCapture}
                                currentLocation={formData.latitude ? {
                                    latitude: formData.latitude,
                                    longitude: formData.longitude,
                                    address: formData.location_name
                                } : null}
                            />

                            <div className="space-y-2">
                                <Label htmlFor="incident_type">Type of Incident *</Label>
                                <Select 
                                    value={formData.incident_type} 
                                    onValueChange={(value) => setFormData(prev => ({...prev, incident_type: value}))}
                                >
                                    <SelectTrigger>
                                        <SelectValue placeholder="Select incident type" />
                                    </SelectTrigger>
                                    <SelectContent>
                                        {incidentTypes.map((type) => (
                                            <SelectItem key={type.value} value={type.value}>
                                                <div className="flex flex-col">
                                                    <span className="flex items-center gap-2 font-medium">
                                                        <span>{type.icon}</span>
                                                        {type.label}
                                                    </span>
                                                    <span className="text-xs text-gray-500">{type.description}</span>
                                                </div>
                                            </SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                            </div>

                            <div className="space-y-2">
                                <Label htmlFor="severity">Severity Level *</Label>
                                <Select 
                                    value={formData.severity} 
                                    onValueChange={(value) => setFormData(prev => ({...prev, severity: value}))}
                                >
                                    <SelectTrigger>
                                        <SelectValue placeholder="Select severity" />
                                    </SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="low">🟢 Low - Minor threat</SelectItem>
                                        <SelectItem value="medium">🟡 Medium - Moderate concern</SelectItem>
                                        <SelectItem value="high">🟠 High - Serious threat</SelectItem>
                                        <SelectItem value="critical">🔴 Critical - Immediate action needed</SelectItem>
                                    </SelectContent>
                                </Select>
                            </div>

                            <div className="space-y-2">
                                <Label htmlFor="description">Description *</Label>
                                <Textarea
                                    id="description"
                                    value={formData.description}
                                    onChange={(e) => setFormData(prev => ({...prev, description: e.target.value}))}
                                    placeholder="Provide detailed information about what you observed. Include time, extent of damage, and any other relevant details..."
                                    rows={4}
                                    className="resize-none"
                                />
                            </div>

                            <Button 
                                type="submit" 
                                disabled={isSubmitting || isVerifying || (locationValidation && !locationValidation.valid)}
                                className="w-full h-12 bg-gradient-to-r from-teal-600 to-blue-600 hover:from-teal-700 hover:to-blue-700 text-white font-semibold rounded-xl shadow-lg transition-all duration-300"
                            >
                                {isSubmitting || isVerifying ? (
                                    <>
                                        <Loader2 className="w-5 h-5 mr-2 animate-spin" />
                                        {isVerifying ? "AI Verifying..." : "Submitting Report..."}
                                    </>
                                ) : (
                                    <>
                                        <Upload className="w-5 h-5 mr-2" />
                                        Submit Report
                                    </>
                                )}
                            </Button>
                        </form>
                    </CardContent>
                </Card>
            </div>
        </div>
    );
}