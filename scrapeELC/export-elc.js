const APP_ID = "VVR2A7ID9Y";
const API_KEY = "c791b7381385c837ab5f0d0118d53145";
const INDEX = "prod_thetoyshop_products";

const FILTER = 'brands:"Early Learning Centre"';
const HITS_PER_PAGE = 1000;
const EXPECTED_COUNT = 291;

const OUTPUT_FILE = "early-learning-centre-products.json";

async function fetchPage(page) {
    const url = `https://${APP_ID}-dsn.algolia.net/1/indexes/${INDEX}/query`;

    const response = await fetch(url, {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
            "X-Algolia-API-Key": API_KEY,
            "X-Algolia-Application-Id": APP_ID
        },
        body: JSON.stringify({
            query: "",
            clickAnalytics: true,
            facets: ["*"],
            filters: FILTER,
            hitsPerPage: HITS_PER_PAGE,
            maxValuesPerFacet: 300,
            page: page
        })
    });

    if (!response.ok) {
        const error = await response.text();
        throw new Error(`Algolia error ${response.status}: ${error}`);
    }

    return response.json();
}

async function exportProducts() {
    console.log("THE TOY SHOP - ELC ALGOLIA EXPORT");
    console.log("======================================");
    console.log(`Index: ${INDEX}`);
    console.log(`Filter: ${FILTER}`);
    console.log("");

    const firstPage = await fetchPage(0);

    const totalProducts = firstPage.nbHits;
    const totalPages = firstPage.nbPages;

    console.log(`Algolia reports ${totalProducts} matching products.`);
    console.log(`Pages required: ${totalPages}`);
    console.log("");

    const allProducts = [...firstPage.hits];

    for (let page = 1; page < totalPages; page++) {
        console.log(`Downloading page ${page + 1} of ${totalPages}...`);

        const result = await fetchPage(page);
        allProducts.push(...result.hits);
    }

    const output = {
        index: INDEX,
        filter: FILTER,
        totalProducts: totalProducts,
        exportedProducts: allProducts.length,
        exportedAt: new Date().toISOString(),
        products: allProducts
    };

    const fs = await import("node:fs/promises");

    await fs.writeFile(
        OUTPUT_FILE,
        JSON.stringify(output, null, 2),
        "utf8"
    );

    console.log("");
    console.log("======================================");
    console.log("EXPORT COMPLETE");
    console.log(`Algolia total: ${totalProducts}`);
    console.log(`Exported: ${allProducts.length}`);
    console.log(`File: ${OUTPUT_FILE}`);

    if (allProducts.length !== totalProducts) {
        console.error("WARNING: Exported count does not match Algolia's total.");
    } else {
        console.log("SUCCESS: All Algolia products exported.");
    }

    if (totalProducts !== EXPECTED_COUNT) {
        console.log(
            `NOTE: The live page previously showed ${EXPECTED_COUNT} products. ` +
            `Algolia currently reports ${totalProducts}.`
        );
    }
}

exportProducts().catch(error => {
    console.error("");
    console.error("EXPORT FAILED:");
    console.error(error.message);
    process.exitCode = 1;
});
