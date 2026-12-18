const db = import('../config/connect.mjs')


const getAllService = async (req, res) => {
    try {
        const data = await db.query('SELECT  * FROM  services');

        res.status(200).json({
            success : true,
            message :"data berhasil di ambil",
            data : data.row[0]
        });
    } catch (error) {
        console.error("error fatching data in services")
        res.status(500).json({
            success : false,
            message :"interval server error"
        });
    };
};