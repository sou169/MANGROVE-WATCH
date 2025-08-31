import React, { useState } from "react";
import { SMSReport } from "@/entities/SMSReport";
import { Report } from "@/entities/Report";
import { InvokeLLM } from "@/integrations/Core";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { MessageSquare, Send, AlertCircle, Phone } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";

// Function to process SMS and convert to structured report
export const processSMSReport = async (phoneNumber, messageContent) => {
    try {
        // Create SMS record
        const smsReport = await SMSReport.create({
            phone_number: phoneNumber,
            message_content: messageContent,
            status: "processing"
        });

        // Use AI to parse the SMS content
        const parseResult = await InvokeLLM({
            prompt: `Parse this SMS report about environmental threats to mangrove forests. Extract:
            1. Incident type (illegal_cutting, waste_dumping, water_pollution, coastal_erosion, illegal_construction, or other)
            2. Location description (any place names or landmarks mentioned)
            3. Severity level (low, medium, high, critical based on urgency words)
            4. Key details for description field
            
            SMS Message: "${messageContent}"
            
            Return a structured response with the extracted information.`,
            response_json_schema: {
                type: "object",
                properties: {
                    incident_type: { type: "string" },
                    location_description: { type: "string" },
                    severity: { type: "string" },
                    description: { type: "string" }
                }
            }
        });

        // Update SMS record with parsed data
        await SMSReport.update(smsReport.id, {
            parsed_incident_type: parseResult.incident_type,
            parsed_location: parseResult.location_description,
            parsed_severity: parseResult.severity,
            status: "converted"
        });

        return {
            success: true,
            smsReport: smsReport,
            parsedData: parseResult
        };
    } catch (error) {
        console.error("Error processing SMS report:", error);
        return { success: false, error: error.message };
    }
};

export default function SMSHandler() {
    const [phoneNumber, setPhoneNumber] = useState("");
    const [message, setMessage] = useState("");
    const [isProcessing, setIsProcessing] = useState(false);
    const [result, setResult] = useState(null);

    const handleSMSSubmit = async (e) => {
        e.preventDefault();
        if (!phoneNumber || !message) return;

        setIsProcessing(true);
        const result = await processSMSReport(phoneNumber, message);
        setResult(result);
        
        if (result.success) {
            setPhoneNumber("");
            setMessage("");
        }
        setIsProcessing(false);
    };

    return (
        <Card className="shadow-lg">
            <CardHeader>
                <CardTitle className="flex items-center gap-2">
                    <MessageSquare className="w-5 h-5 text-blue-600" />
                    SMS Report System
                </CardTitle>
            </CardHeader>
            <CardContent>
                <div className="mb-4 p-4 bg-blue-50 rounded-lg">
                    <div className="flex items-center gap-2 mb-2">
                        <Phone className="w-4 h-4 text-blue-600" />
                        <span className="font-medium text-blue-800">SMS Instructions</span>
                    </div>
                    <p className="text-sm text-blue-700">
                        Send: <strong>ALERT [Location] [Threat Type]</strong>
                    </p>
                    <p className="text-xs text-blue-600 mt-1">
                        Example: "ALERT Mekong Delta illegal tree cutting - multiple trees down near bridge"
                    </p>
                </div>

                <form onSubmit={handleSMSSubmit} className="space-y-4">
                    <div>
                        <label className="block text-sm font-medium mb-2">Phone Number</label>
                        <Input
                            type="tel"
                            value={phoneNumber}
                            onChange={(e) => setPhoneNumber(e.target.value)}
                            placeholder="+1234567890"
                        />
                    </div>
                    <div>
                        <label className="block text-sm font-medium mb-2">SMS Message</label>
                        <Textarea
                            value={message}
                            onChange={(e) => setMessage(e.target.value)}
                            placeholder="ALERT: Illegal tree cutting at Mekong Delta near bridge. Multiple trees down. Urgent!"
                            rows={3}
                        />
                    </div>
                    <Button 
                        type="submit" 
                        disabled={isProcessing || !phoneNumber || !message}
                        className="w-full"
                    >
                        {isProcessing ? "Processing..." : (
                            <>
                                <Send className="w-4 h-4 mr-2" />
                                Process SMS Report
                            </>
                        )}
                    </Button>
                </form>

                {result && (
                    <Alert className={`mt-4 ${result.success ? 'border-green-200' : 'border-red-200'}`}>
                        <AlertCircle className="h-4 w-4" />
                        <AlertDescription>
                            {result.success ? (
                                <div>
                                    <p className="font-medium text-green-800">SMS processed successfully!</p>
                                    <p className="text-sm text-green-600 mt-1">
                                        Detected: {result.parsedData?.incident_type?.replace(/_/g, ' ')} 
                                        ({result.parsedData?.severity} severity)
                                    </p>
                                </div>
                            ) : (
                                <p className="text-red-800">Error: {result.error}</p>
                            )}
                        </AlertDescription>
                    </Alert>
                )}
            </CardContent>
        </Card>
    );
}