import { SNSClient, PublishCommand } from "@aws-sdk/client-sns";

const SNS_ARN = process.env.SNS_ARN;
const TH = Number(process.env.ALERT_THRESHOLD || 80);
const API_URL = process.env.RID_API;

const sns = new SNSClient({});

export const handler = async () => {
  try {
    console.log("Fetching RID API:", API_URL);
    const res = await fetch(API_URL);
    const data = await res.json();

    const regions = data?.data || [];
    const warnings = [];

    // Loop ทุก region
    for (const regionObj of regions) {
      const dams = regionObj.dam || [];

      // Get ทุกเขื่อนใน region
      for (const d of dams) {
        const percent = Number(d.percent_storage || 0);

        if (percent >= TH) {
          warnings.push(
            `${d.name} (${regionObj.region}) | ${percent}% (เกิน ${TH}%)`
          );
        }
      }
    }

    console.log("Warnings:", warnings);

    // ส่ง SNS ถ้ามี percent เกิน threshold
    if (warnings.length > 0) {
      const text =
        `พบเขื่อนที่มีระดับน้ำเกิน ${TH}%:\n\n` +
        warnings.join("\n");

      const cmd = new PublishCommand({
        TopicArn: SNS_ARN,
        Subject: "⚠️ Flood Warning Alert (กรมชลประทาน)",
        Message: text,
      });

      await sns.send(cmd);
      console.log("SNS alert sent successfully!");
    } else {
      console.log("No dangerous dams today.");
    }

    // Response กลับไป API Gateway
    return {
      statusCode: 200,
      headers: {
        "Content-Type": "application/json",
        "Access-Control-Allow-Origin": "*",
      },
      body: JSON.stringify({
        status: "ok",
        date: data.date,
        total_checked: data.total,
        danger_count: warnings.length,
        dangers: warnings,
      }),
    };

  } catch (err) {
    console.error("Error:", err);

    return {
      statusCode: 500,
      headers: {
        "Content-Type": "application/json",
        "Access-Control-Allow-Origin": "*",
      },
      body: JSON.stringify({
        error: err.message,
      }),
    };
  }
};
